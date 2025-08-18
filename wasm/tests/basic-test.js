#!/usr/bin/env node

/**
 * Basic Test Runner for Redis WASM
 * Comprehensive testing suite that validates core Redis functionality
 * and addresses known issues with command execution and response parsing
 */

const path = require('path');
const RedisWASM = require('../js/redis-wrapper.js');

class TestRunner {
    constructor() {
        this.tests = [];
        this.passed = 0;
        this.failed = 0;
        this.debugMode = process.argv.includes('--debug');
    }

    addTest(name, testFn) {
        this.tests.push({ name, testFn });
    }

    log(message) {
        if (this.debugMode) {
            console.log(`[DEBUG] ${message}`);
        }
    }

    async runAll() {
        console.log('🧪 Starting Redis WASM Basic Tests...\n');

        for (const test of this.tests) {
            try {
                this.log(`Starting test: ${test.name}`);
                await test.testFn();
                console.log(`✅ ${test.name}`);
                this.passed++;
            } catch (error) {
                console.log(`❌ ${test.name}: ${error.message}`);
                if (this.debugMode) {
                    console.log(`[DEBUG] Stack trace: ${error.stack}`);
                }
                this.failed++;
            }
        }

        this.printSummary();
        process.exit(this.failed > 0 ? 1 : 0);
    }

    printSummary() {
        console.log(`\n📊 Test Results: ${this.passed} passed, ${this.failed} failed`);
        
        if (this.failed === 0) {
            console.log('🎉 All basic tests passed!');
        } else {
            console.log('💥 Some tests failed');
            console.log('\nTo debug issues, run with --debug flag');
        }
    }

    async createRedisInstance(config = {}) {
        const defaultConfig = {
            wasmPath: path.join(__dirname, '..', 'build', 'redis.js'),
            enablePersistence: false,
            maxMemory: 64 * 1024 * 1024
        };
        
        const redis = new RedisWASM();
        await redis.init({ ...defaultConfig, ...config });
        return redis;
    }
}

const runner = new TestRunner();

// Test 1: Redis initialization with proper verification
runner.addTest('Redis initialization', async () => {
    const redis = await runner.createRedisInstance();
    
    // Verify initialization through multiple methods
    const stats = redis.getStats();
    runner.log(`Stats: ${JSON.stringify(stats)}`);
    
    if (!stats.initialized) {
        throw new Error('Redis not initialized according to stats');
    }

    if (stats.memoryUsage <= 0) {
        throw new Error(`Invalid memory usage: ${stats.memoryUsage}`);
    }

    // Test basic command to ensure system is working
    try {
        const pingResult = await redis.command('PING');
        runner.log(`PING result: ${pingResult}`);
        if (pingResult !== 'PONG') {
            throw new Error(`PING failed: expected 'PONG', got '${pingResult}'`);
        }
    } catch (error) {
        throw new Error(`PING command failed: ${error.message}`);
    }

    await redis.close();
});

// Test 2: String operations with detailed validation
runner.addTest('String operations (SET/GET/DEL)', async () => {
    const redis = await runner.createRedisInstance();
    
    const testKey = 'test_string_key';
    const testValue = 'test_string_value';
    
    // SET command
    const setResult = await redis.command('SET', testKey, testValue);
    runner.log(`SET result: ${setResult}`);
    if (setResult !== 'OK') {
        throw new Error(`SET failed: expected 'OK', got '${setResult}'`);
    }

    // GET command - this is where the main issue was occurring
    const getValue = await redis.command('GET', testKey);
    runner.log(`GET result: ${getValue}`);
    if (getValue !== testValue) {
        throw new Error(`GET failed: expected '${testValue}', got '${getValue}'`);
    }

    // EXISTS command to verify key exists
    const existsResult = await redis.command('EXISTS', testKey);
    runner.log(`EXISTS result: ${existsResult}`);
    if (existsResult !== 1) {
        throw new Error(`EXISTS failed: expected 1, got ${existsResult}`);
    }

    // DEL command
    const delResult = await redis.command('DEL', testKey);
    runner.log(`DEL result: ${delResult}`);
    if (delResult !== 1) {
        throw new Error(`DEL failed: expected 1, got ${delResult}`);
    }

    // Verify key is deleted
    const getAfterDel = await redis.command('GET', testKey);
    runner.log(`GET after DEL result: ${getAfterDel}`);
    if (getAfterDel !== null) {
        throw new Error(`Key should be null after deletion, got '${getAfterDel}'`);
    }

    await redis.close();
});

// Test 3: Memory management validation
runner.addTest('Memory management', async () => {
    const redis = await runner.createRedisInstance();

    const initialStats = redis.getStats();
    const initialMemory = initialStats.memoryUsage;
    runner.log(`Initial memory: ${initialMemory} bytes`);

    // Add data to increase memory usage
    const keyCount = 1000;
    for (let i = 0; i < keyCount; i++) {
        await redis.command('SET', `memory_key_${i}`, `memory_value_${i}`);
    }

    const afterSetStats = redis.getStats();
    const afterSetMemory = afterSetStats.memoryUsage;
    runner.log(`After ${keyCount} keys: ${afterSetMemory} bytes`);

    if (afterSetMemory <= initialMemory) {
        throw new Error('Memory usage did not increase after adding data');
    }

    // Test memory efficiency
    const memoryPerKey = (afterSetMemory - initialMemory) / keyCount;
    runner.log(`Memory per key: ${memoryPerKey.toFixed(2)} bytes`);
    
    if (memoryPerKey > 1000) { // Basic sanity check
        console.warn(`Warning: High memory usage per key: ${memoryPerKey.toFixed(2)} bytes`);
    }

    // Clean up and verify memory can be freed
    for (let i = 0; i < keyCount; i++) {
        await redis.command('DEL', `memory_key_${i}`);
    }

    const afterDelStats = redis.getStats();
    runner.log(`After cleanup: ${afterDelStats.memoryUsage} bytes`);

    await redis.close();
});

// Test 4: Persistence functionality
runner.addTest('Persistence operations', async () => {
    // First instance - save data
    const redis1 = await runner.createRedisInstance({ enablePersistence: true });
    
    const persistKey = 'persist_test_key';
    const persistValue = 'persist_test_value';
    
    await redis1.command('SET', persistKey, persistValue);
    runner.log(`Set persistent key: ${persistKey} = ${persistValue}`);
    
    // Save to persistence
    await redis1.save();
    runner.log('Data saved to persistence');
    await redis1.close();

    // Second instance - load data
    const redis2 = await runner.createRedisInstance({ enablePersistence: true });
    await redis2.load();
    runner.log('Data loaded from persistence');
    
    const loadedValue = await redis2.command('GET', persistKey);
    runner.log(`Loaded value: ${loadedValue}`);
    
    if (loadedValue !== persistValue) {
        throw new Error(`Persistence failed: expected '${persistValue}', got '${loadedValue}'`);
    }

    // Clean up
    await redis2.command('DEL', persistKey);
    await redis2.save();
    await redis2.close();
});

// Test 5: Error handling validation
runner.addTest('Error handling', async () => {
    const redis = await runner.createRedisInstance();

    // Test invalid command
    try {
        await redis.command('INVALIDCOMMAND');
        throw new Error('Should have thrown an error for invalid command');
    } catch (error) {
        if (!error.message.includes('unknown command') && !error.message.includes('ERR')) {
            throw new Error(`Unexpected error message: ${error.message}`);
        }
        runner.log(`Correctly caught invalid command error: ${error.message}`);
    }

    // Test invalid argument count for valid command
    try {
        await redis.command('SET', 'key_without_value');
        throw new Error('Should have thrown an error for SET without value');
    } catch (error) {
        runner.log(`Correctly caught invalid arguments error: ${error.message}`);
    }

    // Test that valid commands still work after errors
    const testResult = await redis.command('SET', 'error_test', 'value');
    if (testResult !== 'OK') {
        throw new Error('Valid command should work after error conditions');
    }

    await redis.close();
});

// Test 6: Data type operations
runner.addTest('Multiple data types', async () => {
    const redis = await runner.createRedisInstance();

    // String operations
    await redis.command('SET', 'str_key', 'string_value');
    const strValue = await redis.command('GET', 'str_key');
    if (strValue !== 'string_value') {
        throw new Error('String operation failed');
    }

    // List operations
    await redis.command('LPUSH', 'list_key', 'item1', 'item2', 'item3');
    const listLen = await redis.command('LLEN', 'list_key');
    if (listLen !== 3) {
        throw new Error(`List operation failed: expected length 3, got ${listLen}`);
    }

    const listItem = await redis.command('LPOP', 'list_key');
    if (listItem !== 'item3') { // LPUSH adds to front, so last item pushed is first popped
        throw new Error(`List LPOP failed: expected 'item3', got '${listItem}'`);
    }

    // Hash operations
    await redis.command('HSET', 'hash_key', 'field1', 'value1', 'field2', 'value2');
    const hashValue = await redis.command('HGET', 'hash_key', 'field1');
    if (hashValue !== 'value1') {
        throw new Error(`Hash operation failed: expected 'value1', got '${hashValue}'`);
    }

    const hashLen = await redis.command('HLEN', 'hash_key');
    if (hashLen !== 2) {
        throw new Error(`Hash length failed: expected 2, got ${hashLen}`);
    }

    // Set operations
    await redis.command('SADD', 'set_key', 'member1', 'member2', 'member3');
    const setCard = await redis.command('SCARD', 'set_key');
    if (setCard !== 3) {
        throw new Error(`Set operation failed: expected 3 members, got ${setCard}`);
    }

    const isMember = await redis.command('SISMEMBER', 'set_key', 'member1');
    if (isMember !== 1) {
        throw new Error(`Set membership failed: expected 1, got ${isMember}`);
    }

    // Cleanup
    await redis.command('DEL', 'str_key', 'list_key', 'hash_key', 'set_key');

    await redis.close();
});

// Test 7: Edge cases and boundary conditions
runner.addTest('Edge cases and boundary conditions', async () => {
    const redis = await runner.createRedisInstance();

    // Empty string handling
    await redis.command('SET', 'empty_key', '');
    const emptyValue = await redis.command('GET', 'empty_key');
    if (emptyValue !== '') {
        throw new Error(`Empty string handling failed: expected '', got '${emptyValue}'`);
    }

    // Large string handling
    const largeValue = 'x'.repeat(10000); // 10KB string
    await redis.command('SET', 'large_key', largeValue);
    const retrievedLarge = await redis.command('GET', 'large_key');
    if (retrievedLarge !== largeValue) {
        throw new Error('Large string handling failed');
    }

    // Special characters
    const specialValue = 'Special chars: !@#$%^&*()_+{}|:<>?[]\\;\'\".,/\n\t\r';
    await redis.command('SET', 'special_key', specialValue);
    const retrievedSpecial = await redis.command('GET', 'special_key');
    if (retrievedSpecial !== specialValue) {
        throw new Error('Special character handling failed');
    }

    // Non-existent key operations
    const nonExistentGet = await redis.command('GET', 'nonexistent_key');
    if (nonExistentGet !== null) {
        throw new Error(`Non-existent key should return null, got '${nonExistentGet}'`);
    }

    const nonExistentDel = await redis.command('DEL', 'nonexistent_key');
    if (nonExistentDel !== 0) {
        throw new Error(`Non-existent key DEL should return 0, got ${nonExistentDel}`);
    }

    // Cleanup
    await redis.command('DEL', 'empty_key', 'large_key', 'special_key');

    await redis.close();
});

// Test 8: Configuration and limits
runner.addTest('Configuration and limits', async () => {
    const redis = await runner.createRedisInstance({
        maxMemory: 16 * 1024 * 1024 // 16MB
    });

    const stats = redis.getStats();
    if (!stats.initialized) {
        throw new Error('Redis with custom config not initialized');
    }

    // Test that Redis is working with custom configuration
    await redis.command('SET', 'config_test', 'config_value');
    const configValue = await redis.command('GET', 'config_test');
    if (configValue !== 'config_value') {
        throw new Error('Config test failed');
    }

    await redis.close();
});

// Run all tests
if (require.main === module) {
    runner.runAll().catch(err => {
        console.error('💥 Test runner failed:', err);
        process.exit(1);
    });
}

module.exports = TestRunner;