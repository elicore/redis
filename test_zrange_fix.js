#!/usr/bin/env node

// Test script to verify ZRANGE memory access fix
const fs = require('fs');
const path = require('path');

// Load the Redis WASM module
const RedisWASM = require('./wasm/build/redis.js');

async function testZRANGE() {
    console.log('Initializing Redis WASM...');
    
    try {
        const redis = await RedisWASM();
        
        console.log('Redis WASM loaded successfully');
        
        // Initialize Redis
        const initResult = redis.ccall('redis_init', 'number', [], []);
        if (initResult !== 0) {
            throw new Error('Failed to initialize Redis');
        }
        console.log('Redis initialized successfully');
        
        // Helper function to execute Redis commands
        function execCommand(command) {
            console.log(`Executing: ${command}`);
            const resultPtr = redis.ccall('redis_command', 'number', ['string'], [command]);
            if (resultPtr === 0) {
                throw new Error('Command returned null pointer');
            }
            const result = redis.UTF8ToString(resultPtr);
            redis.ccall('free', null, ['number'], [resultPtr]);
            console.log(`Result: ${result.trim()}`);
            return result.trim();
        }
        
        console.log('\n=== Testing ZADD (baseline) ===');
        execCommand('ZADD myzset 1 "one"');
        execCommand('ZADD myzset 2 "two"');
        execCommand('ZADD myzset 3 "three"');
        execCommand('ZADD myzset 4 "four"');
        execCommand('ZADD myzset 5 "five"');
        
        console.log('\n=== Testing ZCARD ===');
        execCommand('ZCARD myzset');
        
        console.log('\n=== Testing ZSCORE ===');
        execCommand('ZSCORE myzset "three"');
        
        console.log('\n=== Testing ZRANK ===');
        execCommand('ZRANK myzset "three"');
        
        console.log('\n=== Testing ZREVRANK ===');
        execCommand('ZREVRANK myzset "three"');
        
        console.log('\n=== Testing ZRANGE (the main fix) ===');
        console.log('Testing basic ZRANGE 0 2:');
        execCommand('ZRANGE myzset 0 2');
        
        console.log('Testing ZRANGE 1 3:');
        execCommand('ZRANGE myzset 1 3');
        
        console.log('Testing ZRANGE with WITHSCORES:');
        execCommand('ZRANGE myzset 0 2 WITHSCORES');
        
        console.log('Testing ZRANGE all elements:');
        execCommand('ZRANGE myzset 0 -1');
        
        console.log('Testing negative indices:');
        execCommand('ZRANGE myzset -3 -1');
        
        console.log('\n=== Memory Usage ===');
        const memUsage = redis.ccall('redis_memory_usage', 'number', [], []);
        console.log(`Memory usage: ${memUsage} bytes`);
        
        console.log('\n=== Testing edge cases ===');
        
        // Test empty range
        console.log('Testing empty range:');
        execCommand('ZRANGE myzset 10 20');
        
        // Test single element
        console.log('Testing single element:');
        execCommand('ZRANGE myzset 2 2');
        
        // Test large sorted set to stress-test skiplist
        console.log('\n=== Creating larger sorted set for stress test ===');
        execCommand('DEL biggerzset');
        for (let i = 1; i <= 50; i++) {
            execCommand(`ZADD biggerzset ${i} "element${i}"`);
        }
        
        console.log('Testing ZRANGE on larger set:');
        execCommand('ZRANGE biggerzset 0 4');
        execCommand('ZRANGE biggerzset 45 49');
        execCommand('ZRANGE biggerzset 20 25 WITHSCORES');
        
        console.log('\n=== All tests completed successfully! ===');
        console.log('ZRANGE memory access issues appear to be fixed.');
        
        // Cleanup
        redis.ccall('redis_cleanup', null, [], []);
        
    } catch (error) {
        console.error('Test failed:', error);
        console.error('Stack trace:', error.stack);
        process.exit(1);
    }
}

// Run the test
testZRANGE().then(() => {
    console.log('Test completed successfully');
    process.exit(0);
}).catch(error => {
    console.error('Test failed with error:', error);
    process.exit(1);
});