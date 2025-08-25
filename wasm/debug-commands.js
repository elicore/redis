#!/usr/bin/env node

/**
 * Debug script for testing individual Redis WASM commands
 */

const path = require('path');
const RedisWASM = require('./js/redis-wrapper.js');

async function testCommand(redis, commandStr, description) {
    try {
        console.log(`\n🧪 Testing ${description}: ${commandStr}`);
        const result = await redis.command(...commandStr.split(' '));
        console.log(`✅ Success: ${JSON.stringify(result)}`);
        return true;
    } catch (error) {
        console.log(`❌ Failed: ${error.message}`);
        return false;
    }
}

async function main() {
    console.log('Redis WASM Command Debug Tool\n');

    try {
        const redis = new RedisWASM();
        await redis.init({
            wasmPath: path.join(__dirname, 'build', 'redis.js'),
            enablePersistence: false,
            maxMemory: 64 * 1024 * 1024
        });

        console.log('✅ Redis WASM initialized successfully');

        // Test basic commands first
        const basicTests = [
            ['PING', 'Basic connectivity'],
            ['SET key1 value1', 'String SET'],  
            ['GET key1', 'String GET'],
            ['EXISTS key1', 'Key EXISTS'],
            ['DEL key1', 'Key DELETE']
        ];

        console.log('\n=== BASIC COMMANDS ===');
        for (const [cmd, desc] of basicTests) {
            await testCommand(redis, cmd, desc);
        }

        // Test our new direct implementations
        const directTests = [
            ['SET counter 5', 'Set counter for INCR'],
            ['INCR counter', 'Integer increment'],
            ['HSET user:1 name alice', 'Hash SET'],
            ['HGET user:1 name', 'Hash GET'],
            ['SADD tags redis', 'Set ADD'],
            ['SISMEMBER tags redis', 'Set membership'],
            ['SCARD tags', 'Set cardinality']
        ];

        console.log('\n=== DIRECT IMPLEMENTATION COMMANDS ===');
        for (const [cmd, desc] of directTests) {
            await testCommand(redis, cmd, desc);
        }

        // Test list operations
        const listTests = [
            ['LPUSH tasks task1', 'List push'],
            ['LLEN tasks', 'List length']
        ];

        console.log('\n=== LIST COMMANDS ===');
        for (const [cmd, desc] of listTests) {
            await testCommand(redis, cmd, desc);
        }

        await redis.close();
        console.log('\n✅ All tests completed');

    } catch (error) {
        console.error('❌ Error:', error.message);
        process.exit(1);
    }
}

main().catch(err => {
    console.error('💥 Fatal error:', err);
    process.exit(1);
});