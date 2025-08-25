#!/usr/bin/env node

/**
 * Focused test for the remaining hash encoding issue
 * ASSERTION FAILED: lpValidateNext(lp, &p, lpbytes) at src/listpack.c:1665
 */

const path = require('path');
const RedisWASM = require('./js/redis-wrapper.js');

async function testHashIssue() {
    console.log('=== Redis WASM Hash Issue Test ===\n');

    const redis = new RedisWASM();
    await redis.init({
        wasmPath: path.join(__dirname, 'build', 'redis.js'),
        enablePersistence: false
    });

    try {
        console.log('1. Testing simple HSET (should work):');
        try {
            const result1 = await redis.command('HSET', 'simple_hash', 'key1', 'value1');
            console.log(`✅ HSET simple_hash key1 value1 -> ${result1}`);
            
            const result2 = await redis.command('HGET', 'simple_hash', 'key1');
            console.log(`✅ HGET simple_hash key1 -> ${result2}`);
        } catch (error) {
            console.log(`❌ Simple HSET failed: ${error.message}`);
        }

        console.log('\n2. Testing after other operations (triggers issue):');
        
        // Create some data first (reproduces the issue context)
        await redis.command('SET', 'seq1', 'value1');
        await redis.command('INCR', 'seq_counter');
        await redis.command('INCR', 'seq_counter');
        
        try {
            const result = await redis.command('HSET', 'hash_after_ops', 'field', 'value');
            console.log(`✅ HSET hash_after_ops field value -> ${result}`);
        } catch (error) {
            console.log(`❌ HSET after ops failed: ${error.message}`);
            console.log('This appears to be the listpack validation issue.');
        }

        console.log('\n3. Testing FLUSHDB and retry:');
        await redis.command('FLUSHDB');
        
        try {
            const result = await redis.command('HSET', 'fresh_hash', 'test', 'data');
            console.log(`✅ HSET fresh_hash test data -> ${result}`);
        } catch (error) {
            console.log(`❌ Fresh HSET failed: ${error.message}`);
        }

    } catch (error) {
        console.error('Test failed:', error.message);
    }

    await redis.close();
}

testHashIssue().catch(console.error);