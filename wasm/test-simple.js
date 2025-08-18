#!/usr/bin/env node

// Simple test to check if Redis WASM is working
async function main() {
    try {
        console.log('Loading Redis WASM module...');
        const ModuleExports = require('./build/redis.js');
        const ModuleFactory = ModuleExports.default;
        
        const redis = await ModuleFactory();
        
        console.log('Initializing Redis...');
        const initResult = redis._redis_init();
        if (initResult !== 0) {
            throw new Error('Failed to initialize Redis');
        }
        console.log('Redis initialized successfully!\n');

        // Test basic commands
        console.log('Testing basic commands:');
        
        // Test SET/GET
        console.log('SET test:');
        let result = redis._redis_command('SET testkey testvalue');
        console.log('SET result:', String(result || ''));
        
        result = redis._redis_command('GET testkey');
        console.log('GET result:', String(result || ''));
        
        // Test PING
        console.log('\nPING test:');
        result = redis._redis_command('PING');
        console.log('PING result:', String(result || ''));
        
        // Test ZADD (the one we're debugging)
        console.log('\nZADD test:');
        result = redis._redis_command('ZADD testzset 1.0 member1');
        console.log('ZADD result:', String(result || ''));
        console.log('ZADD result type:', typeof result);
        console.log('ZADD result raw:', result);
        
        // Test ZCARD 
        console.log('\nZCARD test:');
        result = redis._redis_command('ZCARD testzset');
        console.log('ZCARD result:', String(result || ''));
        
        console.log('\nDone!');
        
    } catch (error) {
        console.error('Error:', error.message);
    }
}

main();