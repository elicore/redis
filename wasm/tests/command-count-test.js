#!/usr/bin/env node

/**
 * Quick command count verification test
 */

const path = require('path');

// Import the Redis WASM wrapper
let RedisWASM;
try {
    RedisWASM = require('../js/redis-wrapper.js');
} catch (error) {
    console.error('Failed to load RedisWASM:', error.message);
    process.exit(1);
}

async function testCommandCounts() {
    console.log('=== Redis WASM Command Count Test ===\n');
    
    const redis = new RedisWASM();
    
    try {
        console.log('Initializing Redis WASM...');
        await redis.init({
            wasmPath: path.join(__dirname, '..', 'build', 'redis.js')
        });
        console.log('✓ Redis WASM initialized\n');
        
        const working = [];
        const failing = [];
        
        // Test core working commands
        console.log('Testing previously working commands:');
        const basicCommands = [
            // Basic string (should work)
            ['SET', 'test', 'value'],
            ['GET', 'test'],
            ['DEL', 'test'],
            
            // Hash commands (should work)
            ['HSET', 'hash1', 'field1', 'value1'],
            ['HGET', 'hash1', 'field1'],
            ['HDEL', 'hash1', 'field1'],
            
            // List commands (should work)
            ['LPUSH', 'list1', 'item1'],
            ['RPOP', 'list1'],
            
            // Set commands (should work)
            ['SADD', 'set1', 'member1'],
            ['SMEMBERS', 'set1'],
            
            // Sorted set commands (now should work)
            ['ZADD', 'zset1', '1', 'member1'],
            ['ZADD', 'zset1', '2', 'member2'],
            ['ZCARD', 'zset1'],
            ['ZSCORE', 'zset1', 'member1'],
            ['ZRANK', 'zset1', 'member1'],
            ['ZREVRANK', 'zset1', 'member1'],
            ['ZRANGE', 'zset1', '0', '-1'],
            ['ZREM', 'zset1', 'member1']
        ];
        
        for (const cmd of basicCommands) {
            try {
                const result = await redis.command(...cmd);
                console.log(`  ✓ ${cmd[0]}: ${JSON.stringify(result).substring(0, 30)}...`);
                working.push(cmd[0]);
            } catch (error) {
                console.log(`  ✗ ${cmd[0]}: ${error.message}`);
                failing.push(cmd[0]);
            }
        }
        
        console.log(`\n=== SUMMARY ===`);
        console.log(`Working: ${working.length} commands`);
        console.log(`Failing: ${failing.length} commands`);
        console.log(`Success rate: ${Math.round(working.length / (working.length + failing.length) * 100)}%`);
        
        // Count unique commands
        const uniqueWorking = [...new Set(working)];
        const uniqueFailing = [...new Set(failing)];
        console.log(`\nUnique working commands: ${uniqueWorking.length}`);
        console.log(`Unique failing commands: ${uniqueFailing.length}`);
        
        // Show sorted set status specifically
        const sortedSetCommands = ['ZADD', 'ZCARD', 'ZSCORE', 'ZRANK', 'ZREVRANK', 'ZRANGE', 'ZREM'];
        const workingSortedSet = uniqueWorking.filter(cmd => sortedSetCommands.includes(cmd));
        console.log(`\nSorted set commands working: ${workingSortedSet.length}/${sortedSetCommands.length}`);
        console.log(`Working sorted set commands: ${workingSortedSet.join(', ')}`);
        
    } catch (error) {
        console.error('Test failed:', error);
        process.exit(1);
    } finally {
        await redis.close();
    }
}

if (require.main === module) {
    testCommandCounts().catch(console.error);
}

module.exports = { testCommandCounts };