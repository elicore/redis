#!/usr/bin/env node

const path = require('path');
const RedisWASM = require('./js/redis-wrapper.js');

async function testCommands() {
    const redis = new RedisWASM();
    await redis.init({
        wasmPath: path.join(__dirname, 'build', 'redis.js'),
        enablePersistence: false
    });

    const commands = [
        // Basic working commands
        ['PING'],
        ['SET', 'test', 'value'],
        ['GET', 'test'],
        ['EXISTS', 'test'],
        ['DEL', 'test'],
        
        // Failing commands to debug
        ['INCR', 'counter'], // Should work based on test output
        ['INFO'], // Failing with aeGetApiName
        ['DBSIZE'], // Should work
        ['FLUSHDB'], // Should work
        
        // Hash commands
        ['HSET', 'hash1', 'field1', 'value1'],
        ['HGET', 'hash1', 'field1'],
        ['HEXISTS', 'hash1', 'field1'],
        ['HLEN', 'hash1'],
        
        // List commands  
        ['LPUSH', 'list1', 'item1'],
        ['LLEN', 'list1'],
        
        // Set commands
        ['SADD', 'set1', 'member1'],
        ['SISMEMBER', 'set1', 'member1'],
        ['SCARD', 'set1'],
        
        // Sorted set commands
        ['ZADD', 'zset1', '10', 'member1'],
        ['ZCARD', 'zset1']
    ];

    console.log('Testing individual commands:\n');

    for (const cmd of commands) {
        try {
            const result = await redis.command(...cmd);
            console.log(`✅ ${cmd.join(' ')} -> ${JSON.stringify(result)}`);
        } catch (error) {
            console.log(`❌ ${cmd.join(' ')} -> ERROR: ${error.message}`);
        }
    }

    await redis.close();
}

testCommands().catch(console.error);