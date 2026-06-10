#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

// Import the Redis WASM module
const RedisWASM = require('./wasm/js/redis-wrapper.js');

async function investigateHashEncoding() {
    console.log('=== HASH ENCODING INVESTIGATION ===');
    
    let redis;
    try {
        redis = new RedisWASM();
        await redis.init();
        console.log('Redis WASM instance created successfully');
        
        // Test different hash operations to trigger the encoding issue
        const hashTests = [
            {name: 'HSET simple', commands: ['HSET', 'hash1', 'field1', 'value1']},
            {name: 'HSET multiple fields', commands: ['HSET', 'hash2', 'f1', 'v1', 'f2', 'v2', 'f3', 'v3']},
            {name: 'HGET after HSET', commands: [
                ['HSET', 'hash3', 'field1', 'value1'],
                ['HGET', 'hash3', 'field1']
            ]},
            {name: 'HMSET legacy command', commands: ['HMSET', 'hash4', 'f1', 'v1', 'f2', 'v2']},
            {name: 'Large field/value to trigger encoding conversion', commands: [
                'HSET', 'hash5', 
                'very_long_field_name_that_should_trigger_encoding_conversion_' + 'x'.repeat(100),
                'very_long_value_that_should_trigger_encoding_conversion_' + 'y'.repeat(200)
            ]},
        ];
        
        for (const test of hashTests) {
            console.log(`\n--- Testing: ${test.name} ---`);
            try {
                if (Array.isArray(test.commands[0])) {
                    // Multiple commands
                    for (const cmd of test.commands) {
                        const result = await redis.command(...cmd);
                        console.log(`Command: ${cmd.join(' ')} -> Result: ${JSON.stringify(result)}`);
                    }
                } else {
                    // Single command
                    const result = await redis.command(...test.commands);
                    console.log(`Command: ${test.commands.join(' ')} -> Result: ${JSON.stringify(result)}`);
                }
            } catch (error) {
                console.error(`ERROR in ${test.name}:`, error.message);
                console.error('Stack trace:', error.stack);
                
                // Try to extract more details about the encoding issue
                if (error.message.includes('Unknown hash encoding')) {
                    console.error('CRITICAL: This is the hash encoding panic we need to investigate!');
                    console.error('Error occurred during hash operation - encoding type investigation needed');
                }
            }
        }
        
        // Test hash inspection commands to understand current state
        console.log('\n--- Hash State Inspection ---');
        try {
            const keys = await redis.command('KEYS', 'hash*');
            console.log('Created hash keys:', keys);
            
            for (const key of keys || []) {
                try {
                    const type = await redis.command('TYPE', key);
                    const len = await redis.command('HLEN', key);
                    console.log(`${key}: type=${type}, length=${len}`);
                    
                    // Get debug info if possible
                    try {
                        const debugInfo = await redis.command('DEBUG', 'OBJECT', key);
                        console.log(`${key} debug info: ${debugInfo}`);
                    } catch (debugError) {
                        console.log(`No debug info available for ${key}`);
                    }
                } catch (keyError) {
                    console.error(`Error inspecting ${key}:`, keyError.message);
                }
            }
        } catch (error) {
            console.error('Error during state inspection:', error.message);
        }
        
        // Memory and configuration inspection
        console.log('\n--- Configuration Inspection ---');
        try {
            const configData = [
                ['CONFIG', 'GET', 'hash-max-listpack-entries'],
                ['CONFIG', 'GET', 'hash-max-listpack-value'],
                ['CONFIG', 'GET', 'proto-max-bulk-len'],
                ['MEMORY', 'USAGE', 'hash1']
            ];
            
            for (const cmd of configData) {
                try {
                    const result = await redis.command(...cmd);
                    console.log(`${cmd.join(' ')}: ${JSON.stringify(result)}`);
                } catch (err) {
                    console.log(`${cmd.join(' ')}: Command failed - ${err.message}`);
                }
            }
        } catch (error) {
            console.error('Config inspection error:', error.message);
        }
        
    } catch (error) {
        console.error('Fatal error during hash encoding investigation:', error.message);
        console.error('Stack trace:', error.stack);
    } finally {
        if (redis) {
            try {
                await redis.close();
                console.log('Redis instance cleaned up');
            } catch (cleanupError) {
                console.error('Cleanup error:', cleanupError.message);
            }
        }
    }
}

// Test APPEND and SETRANGE for string size limits issue
async function investigateStringSizeLimits() {
    console.log('\n\n=== STRING SIZE LIMITS INVESTIGATION ===');
    
    let redis;
    try {
        redis = new RedisWASM();
        await redis.init();
        console.log('Redis WASM instance created for string tests');
        
        // Test APPEND with increasing sizes
        const appendTests = [
            {name: 'Small APPEND', size: 10},
            {name: 'Medium APPEND', size: 1024},
            {name: 'Large APPEND', size: 10240},
            {name: 'Very Large APPEND', size: 102400},
            {name: 'Huge APPEND', size: 1024000},
        ];
        
        for (const test of appendTests) {
            console.log(`\n--- Testing: ${test.name} (${test.size} bytes) ---`);
            try {
                const data = 'x'.repeat(test.size);
                
                // Set initial value
                await redis.command('SET', `str_${test.size}`, 'initial');
                
                // Try APPEND
                const appendResult = await redis.command('APPEND', `str_${test.size}`, data);
                console.log(`APPEND result: ${appendResult} (new length)`);
                
                // Try SETRANGE
                const setrangeResult = await redis.command('SETRANGE', `str_${test.size}`, 0, data);
                console.log(`SETRANGE result: ${setrangeResult} (new length)`);
                
            } catch (error) {
                console.error(`ERROR in ${test.name}:`, error.message);
                console.error('This might be the proto-max-bulk-len limit issue!');
            }
        }
        
        // Check proto-max-bulk-len configuration
        console.log('\n--- String Limits Configuration ---');
        try {
            const protoMaxBulk = await redis.command('CONFIG', 'GET', 'proto-max-bulk-len');
            console.log('proto-max-bulk-len:', protoMaxBulk);
            
            // Try to temporarily increase the limit if possible
            try {
                await redis.command('CONFIG', 'SET', 'proto-max-bulk-len', '10485760'); // 10MB
                console.log('Temporarily increased proto-max-bulk-len to 10MB');
                
                // Re-test large APPEND/SETRANGE
                const largeData = 'z'.repeat(1024000);
                const appendResult = await redis.command('APPEND', 'test_large_after_config', largeData);
                console.log('Large APPEND after config change:', appendResult);
                
            } catch (configError) {
                console.error('Could not modify proto-max-bulk-len:', configError.message);
            }
        } catch (error) {
            console.error('Error checking proto-max-bulk-len:', error.message);
        }
        
    } catch (error) {
        console.error('Fatal error during string size investigation:', error.message);
    } finally {
        if (redis) {
            try {
                await redis.close();
            } catch (cleanupError) {
                console.error('Cleanup error:', cleanupError.message);
            }
        }
    }
}

// Run both investigations
async function runFullInvestigation() {
    await investigateHashEncoding();
    await investigateStringSizeLimits();
    
    console.log('\n=== INVESTIGATION COMPLETE ===');
    console.log('Check the output above for specific error patterns and root causes');
}

if (require.main === module) {
    runFullInvestigation().catch(error => {
        console.error('Investigation failed:', error);
        process.exit(1);
    });
}

module.exports = { investigateHashEncoding, investigateStringSizeLimits };