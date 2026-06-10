#!/usr/bin/env node

const RedisWASM = require('./wasm/js/redis-wrapper.js');

async function simpleHashTest() {
    console.log('=== SIMPLE HASH TEST ===');
    
    let redis;
    try {
        redis = new RedisWASM();
        await redis.init();
        console.log('Redis WASM instance created successfully');
        
        // Test the very first HSET command
        console.log('Attempting HSET command...');
        const result = await redis.command('HSET', 'test', 'field', 'value');
        console.log('HSET result:', result);
        
    } catch (error) {
        console.error('Error:', error.message);
        console.error('Stack:', error.stack);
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

if (require.main === module) {
    simpleHashTest().catch(error => {
        console.error('Test failed:', error);
        process.exit(1);
    });
}