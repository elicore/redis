#!/usr/bin/env node

const path = require('path');
const RedisWASM = require('./js/redis-wrapper.js');

async function debugIncrIssue() {
    const redis = new RedisWASM();
    await redis.init({
        wasmPath: path.join(__dirname, 'build', 'redis.js'),
        enablePersistence: false
    });

    console.log('=== Debug INCR Issue ===\n');

    try {
        // Test scenario that works
        console.log('1. INCR on new key (should work):');
        const result1 = await redis.command('INCR', 'test_new');
        console.log(`✅ INCR test_new -> ${result1}\n`);

        // Test scenario that works 
        console.log('2. INCR on existing INCR key (should work):');
        const result2 = await redis.command('INCR', 'test_new');
        console.log(`✅ INCR test_new -> ${result2}\n`);

        // Test scenario that fails
        console.log('3. SET then INCR (fails):');
        const setResult = await redis.command('SET', 'test_set', '42');
        console.log(`✅ SET test_set 42 -> ${setResult}`);
        
        try {
            const incrResult = await redis.command('INCR', 'test_set');
            console.log(`✅ INCR test_set -> ${incrResult}`);
        } catch (error) {
            console.log(`❌ INCR test_set -> ERROR: ${error.message}`);
        }

    } catch (error) {
        console.error('Test failed:', error.message);
    }

    await redis.close();
}

debugIncrIssue().catch(console.error);