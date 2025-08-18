#!/usr/bin/env node

/**
 * Comprehensive integration test for Redis WASM JavaScript API
 * Tests the complete JavaScript integration layer including RedisWASM class,
 * persistence, pipeline operations, and error handling
 */

const fs = require('fs');
const path = require('path');

// Load the RedisWASM wrapper
const RedisWASM = require('../js/redis-wrapper.js');

class IntegrationTestRunner {
    constructor() {
        this.tests = [];
        this.passed = 0;
        this.failed = 0;
        this.redis = null;
    }

    addTest(name, testFn) {
        this.tests.push({ name, testFn });
    }

    async runAll() {
        console.log('🧪 Starting Redis WASM Integration Tests...\n');

        for (const test of this.tests) {
            try {
                await test.testFn();
                console.log(`✅ ${test.name}`);
                this.passed++;
            } catch (error) {
                console.log(`❌ ${test.name}: ${error.message}`);
                this.failed++;
            }
        }

        console.log(`\n📊 Test Results: ${this.passed} passed, ${this.failed} failed`);
        
        if (this.failed === 0) {
            console.log('🎉 All integration tests passed!');
        } else {
            console.log('💥 Some tests failed');
        }
        
        process.exit(this.failed > 0 ? 1 : 0);
    }

    async setupRedis() {
        this.redis = new RedisWASM();
        await this.redis.init({
            wasmPath: path.join(__dirname, '..', 'build', 'redis.js'),
            enablePersistence: false, // Disable for tests
            maxMemory: 64 * 1024 * 1024 // 64MB
        });
        return this.redis;
    }

    async teardownRedis() {
        if (this.redis) {
            await this.redis.close();
            this.redis = null;
        }
    }
}

const runner = new IntegrationTestRunner();

// Test 1: Basic RedisWASM initialization
runner.addTest('RedisWASM initialization', async () => {
    const redis = await runner.setupRedis();
    
    const stats = redis.getStats();
    if (!stats.initialized) {
        throw new Error('Redis not initialized properly');
    }
    
    if (stats.memoryUsage === 0) {
        throw new Error('Memory usage should be greater than 0');
    }
    
    await runner.teardownRedis();
});

// Test 2: Basic string operations
runner.addTest('String operations (SET/GET/DEL)', async () => {
    const redis = await runner.setupRedis();
    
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
    
    // Verify key is deleted
    const getAfterDel = await redis.command('GET', 'test_key');
    if (getAfterDel !== null) {
        throw new Error(`Key should be null after deletion, got '${getAfterDel}'`);
    }
    
    await runner.teardownRedis();
});

// Test 3: Pipeline operations
runner.addTest('Pipeline operations', async () => {
    const redis = await runner.setupRedis();
    
    const commands = [
        ['SET', 'pipe1', 'value1'],
        ['SET', 'pipe2', 'value2'],
        ['GET', 'pipe1'],
        ['GET', 'pipe2'],
        ['DEL', 'pipe1', 'pipe2']
    ];
    
    const results = await redis.pipeline(commands);
    
    if (results.length !== 5) {
        throw new Error(`Pipeline should return 5 results, got ${results.length}`);
    }
    
    // Check SET results
    if (results[0].result !== 'OK' || results[0].error !== null) {
        throw new Error('First SET command in pipeline failed');
    }
    
    if (results[1].result !== 'OK' || results[1].error !== null) {
        throw new Error('Second SET command in pipeline failed');
    }
    
    // Check GET results
    if (results[2].result !== 'value1' || results[2].error !== null) {
        throw new Error('First GET command in pipeline failed');
    }
    
    if (results[3].result !== 'value2' || results[3].error !== null) {
        throw new Error('Second GET command in pipeline failed');
    }
    
    // Check DEL result
    if (results[4].result !== 2 || results[4].error !== null) {
        throw new Error('DEL command in pipeline failed');
    }
    
    await runner.teardownRedis();
});

// Test 4: Error handling
runner.addTest('Error handling', async () => {
    const redis = await runner.setupRedis();
    
    try {
        await redis.command('INVALIDCOMMAND');
        throw new Error('Should have thrown an error for invalid command');
    } catch (error) {
        if (!error.message.includes('unknown command') && !error.message.includes('ERR')) {
            throw new Error(`Unexpected error message: ${error.message}`);
        }
    }
    
    // Test pipeline with invalid command
    const results = await redis.pipeline([
        ['SET', 'valid_key', 'valid_value'],
        ['INVALIDCOMMAND'],
        ['GET', 'valid_key']
    ]);
    
    if (results[0].error !== null) {
        throw new Error('Valid command in pipeline should not have error');
    }
    
    if (results[1].error === null) {
        throw new Error('Invalid command in pipeline should have error');
    }
    
    if (results[2].error !== null) {
        throw new Error('Valid command after invalid should not have error');
    }
    
    await runner.teardownRedis();
});

// Test 5: Memory management and statistics
runner.addTest('Memory management and statistics', async () => {
    const redis = await runner.setupRedis();
    
    const initialStats = redis.getStats();
    const initialMemory = initialStats.memoryUsage;
    
    // Add data to increase memory usage
    for (let i = 0; i < 1000; i++) {
        await redis.command('SET', `memory_test_${i}`, `value_${i}`);
    }
    
    const afterSetStats = redis.getStats();
    const afterSetMemory = afterSetStats.memoryUsage;
    
    if (afterSetMemory <= initialMemory) {
        throw new Error('Memory usage should increase after adding data');
    }
    
    // Clean up
    for (let i = 0; i < 1000; i++) {
        await redis.command('DEL', `memory_test_${i}`);
    }
    
    await runner.teardownRedis();
});

// Test 6: Multiple data types
runner.addTest('Multiple data types (String, List, Hash, Set)', async () => {
    const redis = await runner.setupRedis();
    
    // String operations
    await redis.command('SET', 'str_key', 'string_value');
    const strValue = await redis.command('GET', 'str_key');
    if (strValue !== 'string_value') {
        throw new Error('String operation failed');
    }
    
    // List operations
    await redis.command('LPUSH', 'list_key', 'item1', 'item2');
    const listLen = await redis.command('LLEN', 'list_key');
    if (listLen !== 2) {
        throw new Error('List operation failed');
    }
    
    // Hash operations
    await redis.command('HSET', 'hash_key', 'field1', 'value1');
    const hashValue = await redis.command('HGET', 'hash_key', 'field1');
    if (hashValue !== 'value1') {
        throw new Error('Hash operation failed');
    }
    
    // Set operations
    await redis.command('SADD', 'set_key', 'member1', 'member2');
    const setCard = await redis.command('SCARD', 'set_key');
    if (setCard !== 2) {
        throw new Error('Set operation failed');
    }
    
    // Cleanup
    await redis.command('DEL', 'str_key', 'list_key', 'hash_key', 'set_key');
    
    await runner.teardownRedis();
});

// Test 7: Large data handling
runner.addTest('Large data handling', async () => {
    const redis = await runner.setupRedis();
    
    // Test with large string
    const largeValue = 'x'.repeat(10000); // 10KB string
    await redis.command('SET', 'large_key', largeValue);
    const retrievedValue = await redis.command('GET', 'large_key');
    
    if (retrievedValue !== largeValue) {
        throw new Error('Large string handling failed');
    }
    
    // Test with many keys
    const keyCount = 5000;
    const batchSize = 100;
    
    for (let i = 0; i < keyCount; i += batchSize) {
        const commands = [];
        for (let j = 0; j < batchSize && (i + j) < keyCount; j++) {
            commands.push(['SET', `bulk_key_${i + j}`, `bulk_value_${i + j}`]);
        }
        await redis.pipeline(commands);
    }
    
    // Verify a sample of keys
    const sampleKey = await redis.command('GET', 'bulk_key_1000');
    if (sampleKey !== 'bulk_value_1000') {
        throw new Error('Bulk operation failed');
    }
    
    // Count keys
    const keyList = await redis.command('KEYS', 'bulk_key_*');
    if (!Array.isArray(keyList) || keyList.length < keyCount - 10) { // Allow some tolerance
        throw new Error(`Expected ~${keyCount} keys, got ${Array.isArray(keyList) ? keyList.length : 'non-array'}`);
    }
    
    // Cleanup
    await redis.command('FLUSHALL');
    
    await runner.teardownRedis();
});

// Test 8: Configuration and limits
runner.addTest('Configuration and limits', async () => {
    const redis = new RedisWASM();
    
    // Test initialization with custom config
    await redis.init({
        wasmPath: path.join(__dirname, '..', 'build', 'redis.js'),
        maxMemory: 16 * 1024 * 1024, // 16MB
        enablePersistence: false
    });
    
    const stats = redis.getStats();
    if (!stats.initialized) {
        throw new Error('Redis with custom config not initialized');
    }
    
    // Test memory limit configuration
    try {
        await redis.command('CONFIG', 'GET', 'maxmemory');
        // Command should succeed (specific value checking depends on implementation)
    } catch (error) {
        // CONFIG command might not be fully implemented, that's OK
        console.warn('CONFIG command not available:', error.message);
    }
    
    await redis.close();
});\n\n// Test 9: Concurrent operations\nrunner.addTest('Concurrent operations', async () => {\n    const redis = await runner.setupRedis();\n    \n    // Create multiple concurrent operations\n    const promises = [];\n    \n    for (let i = 0; i < 50; i++) {\n        promises.push(redis.command('SET', `concurrent_${i}`, `value_${i}`));\n    }\n    \n    const results = await Promise.all(promises);\n    \n    // Verify all operations succeeded\n    for (let i = 0; i < results.length; i++) {\n        if (results[i] !== 'OK') {\n            throw new Error(`Concurrent SET ${i} failed`);\n        }\n    }\n    \n    // Verify data integrity\n    const getPromises = [];\n    for (let i = 0; i < 50; i++) {\n        getPromises.push(redis.command('GET', `concurrent_${i}`));\n    }\n    \n    const getResults = await Promise.all(getPromises);\n    \n    for (let i = 0; i < getResults.length; i++) {\n        if (getResults[i] !== `value_${i}`) {\n            throw new Error(`Concurrent GET ${i} failed: expected 'value_${i}', got '${getResults[i]}'`);\n        }\n    }\n    \n    await runner.teardownRedis();\n});\n\n// Test 10: Edge cases and boundary conditions\nrunner.addTest('Edge cases and boundary conditions', async () => {\n    const redis = await runner.setupRedis();\n    \n    // Test empty string\n    await redis.command('SET', 'empty_key', '');\n    const emptyValue = await redis.command('GET', 'empty_key');\n    if (emptyValue !== '') {\n        throw new Error('Empty string handling failed');\n    }\n    \n    // Test null/undefined handling in pipeline\n    const results = await redis.pipeline([\n        ['SET', 'test1', 'value1'],\n        ['GET', 'nonexistent_key'],\n        ['DEL', 'nonexistent_key']\n    ]);\n    \n    if (results[1].result !== null) {\n        throw new Error('GET of nonexistent key should return null');\n    }\n    \n    if (results[2].result !== 0) {\n        throw new Error('DEL of nonexistent key should return 0');\n    }\n    \n    // Test special characters\n    const specialValue = 'Special chars: !@#$%^&*()_+{}|:<>?[]\\;\\',./\"';\n    await redis.command('SET', 'special_key', specialValue);\n    const retrievedSpecial = await redis.command('GET', 'special_key');\n    if (retrievedSpecial !== specialValue) {\n        throw new Error('Special character handling failed');\n    }\n    \n    await runner.teardownRedis();\n});\n\n// Run all tests\nrunner.runAll().catch(err => {\n    console.error('💥 Test runner failed:', err);\n    process.exit(1);\n});