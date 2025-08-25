#!/usr/bin/env node

/**
 * Comprehensive test for data structure commands to reproduce memory bounds violations
 * Tests various scenarios that might trigger WASM memory access issues
 */

const path = require('path');
const RedisWASM = require('./js/redis-wrapper.js');

async function testDataStructureMemoryBounds() {
    const redis = new RedisWASM();
    await redis.init({
        wasmPath: path.join(__dirname, 'build', 'redis.js'),
        enablePersistence: false
    });

    console.log('=== Testing Data Structure Commands for Memory Bounds Issues ===\n');

    const tests = [
        {
            name: 'Basic INCR on new key',
            commands: [
                ['INCR', 'counter1']
            ]
        },
        {
            name: 'INCR on existing string',
            commands: [
                ['SET', 'counter2', '10'],
                ['INCR', 'counter2']
            ]
        },
        {
            name: 'INCR with invalid value (should return error)',
            commands: [
                ['SET', 'invalid', 'not_a_number'],
                ['INCR', 'invalid']
            ]
        },
        {
            name: 'Hash operations sequence',
            commands: [
                ['HSET', 'hash1', 'field1', 'value1'],
                ['HGET', 'hash1', 'field1'],
                ['HEXISTS', 'hash1', 'field1'],
                ['HLEN', 'hash1'],
                ['HSET', 'hash1', 'field2', 'value2', 'field3', 'value3'],
                ['HLEN', 'hash1']
            ]
        },
        {
            name: 'List operations sequence',
            commands: [
                ['LPUSH', 'list1', 'item1', 'item2', 'item3'],
                ['LLEN', 'list1'],
                ['RPUSH', 'list1', 'item4', 'item5'],
                ['LLEN', 'list1']
            ]
        },
        {
            name: 'Set operations sequence',
            commands: [
                ['SADD', 'set1', 'member1', 'member2', 'member3'],
                ['SCARD', 'set1'],
                ['SISMEMBER', 'set1', 'member1'],
                ['SISMEMBER', 'set1', 'nonexistent'],
                ['SADD', 'set1', 'member1'], // duplicate
                ['SCARD', 'set1']
            ]
        },
        {
            name: 'Sorted set operations sequence',
            commands: [
                ['ZADD', 'zset1', '10', 'member1', '20', 'member2', '30', 'member3'],
                ['ZCARD', 'zset1'],
                ['ZSCORE', 'zset1', 'member2'],
                ['ZADD', 'zset1', '25', 'member4'],
                ['ZCARD', 'zset1']
            ]
        },
        {
            name: 'Large data stress test',
            commands: []
        },
        {
            name: 'Mixed type operations (should cause WRONGTYPE errors)',
            commands: [
                ['SET', 'stringkey', 'stringvalue'],
                ['HGET', 'stringkey', 'field'], // WRONGTYPE
                ['LPUSH', 'stringkey', 'item'], // WRONGTYPE
                ['SADD', 'stringkey', 'member'], // WRONGTYPE
                ['ZADD', 'stringkey', '10', 'member'] // WRONGTYPE
            ]
        }
    ];

    // Generate large data stress test commands
    for (let i = 0; i < 100; i++) {
        tests[7].commands.push(['HSET', 'largehash', `field${i}`, `value${i}`]);
    }
    tests[7].commands.push(['HLEN', 'largehash']);

    let totalTests = 0;
    let passedTests = 0;
    let memoryErrors = 0;

    for (const test of tests) {
        console.log(`\n--- ${test.name} ---`);
        
        for (const cmd of test.commands) {
            totalTests++;
            try {
                const startTime = Date.now();
                const result = await redis.command(...cmd);
                const duration = Date.now() - startTime;
                
                console.log(`✅ ${cmd.join(' ')} -> ${JSON.stringify(result)} (${duration}ms)`);
                passedTests++;
                
                // Check for suspiciously slow operations (might indicate memory issues)
                if (duration > 100) {
                    console.log(`⚠️  Slow operation: ${duration}ms`);
                }
                
            } catch (error) {
                console.log(`❌ ${cmd.join(' ')} -> ERROR: ${error.message}`);
                
                // Check for memory-related errors
                if (error.message.includes('memory') || 
                    error.message.includes('bounds') || 
                    error.message.includes('access')) {
                    memoryErrors++;
                    console.log(`🚨 MEMORY ERROR DETECTED: ${error.message}`);
                }
            }
        }
    }

    console.log('\n=== Memory Bounds Test Results ===');
    console.log(`Total commands tested: ${totalTests}`);
    console.log(`Successful: ${passedTests}`);
    console.log(`Failed: ${totalTests - passedTests}`);
    console.log(`Memory-related errors: ${memoryErrors}`);
    
    if (memoryErrors > 0) {
        console.log('🚨 MEMORY BOUNDS VIOLATIONS DETECTED!');
    } else {
        console.log('✅ No memory bounds violations detected in this test');
    }

    await redis.close();
}

// Add uncaught exception handler to catch WASM crashes
process.on('uncaughtException', (error) => {
    console.log('\n🚨 UNCAUGHT EXCEPTION (possible WASM crash):');
    console.log(error.message);
    console.log(error.stack);
    process.exit(1);
});

process.on('unhandledRejection', (error) => {
    console.log('\n🚨 UNHANDLED REJECTION:');
    console.log(error.message);
    console.log(error.stack);
    process.exit(1);
});

testDataStructureMemoryBounds().catch((error) => {
    console.error('\n🚨 TEST SUITE CRASHED:', error.message);
    console.error(error.stack);
    process.exit(1);
});