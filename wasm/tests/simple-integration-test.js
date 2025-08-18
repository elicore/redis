#!/usr/bin/env node

/**
 * Simple integration test for Redis WASM JavaScript API
 * Tests the basic functionality of the JavaScript integration layer
 */

const path = require('path');

// Load the RedisWASM wrapper
const RedisWASM = require('../js/redis-wrapper.js');

async function runTests() {
    console.log('🧪 Starting Redis WASM Integration Tests...\n');

    let passed = 0;
    let failed = 0;

    async function test(name, testFn) {
        try {
            await testFn();
            console.log(`✅ ${name}`);
            passed++;
        } catch (error) {
            console.log(`❌ ${name}: ${error.message}`);
            failed++;
        }
    }

    // Test 1: Basic initialization
    await test('RedisWASM initialization', async () => {
        const redis = new RedisWASM();
        await redis.init({
            wasmPath: path.join(__dirname, '..', 'build', 'redis.js'),
            enablePersistence: false,
            maxMemory: 64 * 1024 * 1024
        });
        
        const stats = redis.getStats();
        if (!stats.initialized) {
            throw new Error('Redis not initialized properly');
        }
        
        await redis.close();
    });

    // Test 2: Basic string operations
    await test('Basic string operations', async () => {
        const redis = new RedisWASM();
        await redis.init({
            wasmPath: path.join(__dirname, '..', 'build', 'redis.js'),
            enablePersistence: false
        });
        
        // SET command
        const setResult = await redis.command('SET', 'test_key', 'test_value');
        if (setResult !== 'OK') {
            throw new Error(`SET failed: expected 'OK', got '${setResult}'`);
        }
        
        // GET command
        const getValue = await redis.command('GET', 'test_key');
        if (getValue !== 'test_value') {
            throw new Error(`GET failed: expected 'test_value', got '${getValue}'`);
        }
        
        // DEL command
        const delResult = await redis.command('DEL', 'test_key');
        if (delResult !== 1) {
            throw new Error(`DEL failed: expected 1, got ${delResult}`);
        }
        
        await redis.close();
    });

    // Test 3: Pipeline operations
    await test('Pipeline operations', async () => {
        const redis = new RedisWASM();
        await redis.init({
            wasmPath: path.join(__dirname, '..', 'build', 'redis.js'),
            enablePersistence: false
        });
        
        const commands = [
            ['SET', 'pipe1', 'value1'],
            ['SET', 'pipe2', 'value2'],
            ['GET', 'pipe1'],
            ['GET', 'pipe2']
        ];
        
        const results = await redis.pipeline(commands);
        
        if (results.length !== 4) {
            throw new Error(`Pipeline should return 4 results, got ${results.length}`);
        }
        
        // Check results
        if (results[0].result !== 'OK' || results[0].error !== null) {
            throw new Error('First SET command in pipeline failed');
        }
        
        if (results[2].result !== 'value1' || results[2].error !== null) {
            throw new Error('First GET command in pipeline failed');
        }
        
        await redis.close();
    });

    // Test 4: Error handling
    await test('Error handling', async () => {
        const redis = new RedisWASM();
        await redis.init({
            wasmPath: path.join(__dirname, '..', 'build', 'redis.js'),
            enablePersistence: false
        });
        
        try {
            await redis.command('INVALIDCOMMAND');
            throw new Error('Should have thrown an error for invalid command');
        } catch (error) {
            if (!error.message.includes('unknown command') && !error.message.includes('ERR')) {
                throw new Error(`Unexpected error message: ${error.message}`);
            }
        }
        
        await redis.close();
    });

    // Test 5: Memory statistics
    await test('Memory statistics', async () => {
        const redis = new RedisWASM();
        await redis.init({
            wasmPath: path.join(__dirname, '..', 'build', 'redis.js'),
            enablePersistence: false
        });
        
        const stats = redis.getStats();
        if (typeof stats.memoryUsage !== 'number') {
            throw new Error('Memory usage should be a number');
        }
        
        if (stats.memoryUsage <= 0) {
            throw new Error('Memory usage should be greater than 0');
        }
        
        await redis.close();
    });

    console.log(`\n📊 Test Results: ${passed} passed, ${failed} failed`);
    
    if (failed === 0) {
        console.log('🎉 All integration tests passed!');
    } else {
        console.log('💥 Some tests failed');
    }
    
    process.exit(failed > 0 ? 1 : 0);
}

// Run the tests
runTests().catch(err => {
    console.error('💥 Test runner failed:', err);
    process.exit(1);
});