#!/usr/bin/env node

/**
 * Simple test for INCR command with enhanced debugging
 */

const RedisWASM = require('./wasm/js/redis-wrapper.js');

async function testIncrWithDebug() {
    const redis = new RedisWASM();
    
    console.log('=== Enhanced Debug Test for INCR ===\n');
    
    try {
        await redis.init();
        console.log('Redis initialized successfully\n');
        
        console.log('1. Testing INCR on new key (should work)...');
        try {
            const result1 = await redis.command('INCR', 'test_new');
            console.log('✅ INCR test_new:', result1);
        } catch (error) {
            console.log('❌ INCR test_new failed:', error.message);
        }
        
        console.log('\n2. Setting up existing key...');
        try {
            const setResult = await redis.command('SET', 'test_existing', '42');
            console.log('✅ SET test_existing 42:', setResult);
        } catch (error) {
            console.log('❌ SET failed:', error.message);
            return;
        }
        
        console.log('\n3. Testing INCR on existing key (this should fail with alignment fault)...');
        try {
            const result2 = await redis.command('INCR', 'test_existing');
            console.log('✅ INCR test_existing:', result2);
        } catch (error) {
            console.log('❌ INCR test_existing failed:', error.message);
            console.log('This is the alignment fault we need to fix!');
        }
        
    } catch (error) {
        console.error('Test initialization failed:', error.message);
    } finally {
        if (redis.initialized) {
            try {
                await redis.destroy();
            } catch (e) {
                console.log('Cleanup completed');
            }
        }
    }
}

// Add uncaught exception handler to catch WASM crashes
process.on('uncaughtException', (error) => {
    console.log('\n🚨 UNCAUGHT EXCEPTION (WASM crash):');
    console.log(error.message);
    console.log(error.stack);
    process.exit(1);
});

testIncrWithDebug().catch(console.error);