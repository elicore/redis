#!/usr/bin/env node

/**
 * Essential Integration Test Suite for Redis WASM - 20 Essential Commands
 * 
 * Tests the JavaScript integration layer focusing on the 20 essential commands:
 * PING, SET, GET, DEL, EXISTS, INCR, HSET, HGET, HLEN, HEXISTS, 
 * LPUSH, LLEN, SADD, SISMEMBER, SCARD, ZADD, ZCARD, INFO, FLUSHDB, DBSIZE
 * 
 * Focus areas:
 * - Pipeline operations with essential commands
 * - Persistence with essential commands  
 * - Error handling and recovery
 * - Memory management during integration scenarios
 * - Concurrent operations
 */

const path = require('path');
const RedisWASM = require('../js/redis-wrapper.js');

class EssentialIntegrationTestRunner {
    constructor() {
        this.tests = [];
        this.passed = 0;
        this.failed = 0;
        this.redis = null;
        this.verbose = process.argv.includes('--verbose');
    }

    addTest(name, testFn) {
        this.tests.push({ name, testFn });
    }

    log(message) {
        if (this.verbose) {
            console.log(`[VERBOSE] ${message}`);
        }
    }

    async runAll() {
        console.log('🧪 Redis WASM Essential Integration Tests - 20 Commands\n');
        console.log('Testing integration scenarios for:');
        console.log('PING, SET, GET, DEL, EXISTS, INCR, HSET, HGET, HLEN, HEXISTS,');
        console.log('LPUSH, LLEN, SADD, SISMEMBER, SCARD, ZADD, ZCARD, INFO, FLUSHDB, DBSIZE\n');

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
            console.log('🎉 All essential integration tests passed!');
        } else {
            console.log('💥 Some integration tests failed');
        }
        
        process.exit(this.failed > 0 ? 1 : 0);
    }

    async setupRedis() {
        const redis = new RedisWASM();
        await redis.init({
            wasmPath: path.join(__dirname, '..', 'build', 'redis.js'),
            enablePersistence: false,
            maxMemory: 64 * 1024 * 1024 // 64MB
        });
        return redis;
    }

    async teardownRedis(redis) {
        if (redis) {
            await redis.close();
        }
    }
}

const runner = new EssentialIntegrationTestRunner();

// Test 1: Basic RedisWASM initialization with essential commands
runner.addTest('RedisWASM initialization with essential commands', async () => {
    const redis = await runner.setupRedis();
    
    const stats = redis.getStats();
    if (!stats.initialized) {
        throw new Error('Redis not initialized properly');
    }
    
    // Test basic essential commands work after initialization
    await redis.command('PING');
    const info = await redis.command('INFO');
    if (typeof info !== 'string') {
        throw new Error('INFO command failed');
    }
    
    const dbsize = await redis.command('DBSIZE');
    if (typeof dbsize !== 'number') {
        throw new Error('DBSIZE command failed');
    }
    
    await runner.teardownRedis(redis);
});

// Test 2: Essential string operations integration
runner.addTest('Essential string operations integration', async () => {
    const redis = await runner.setupRedis();
    
    // SET -> GET -> EXISTS -> DEL sequence
    const setResult = await redis.command('SET', 'test_key', 'test_value');
    if (setResult !== 'OK') {
        throw new Error(`SET failed: expected 'OK', got '${setResult}'`);
    }
    
    const getValue = await redis.command('GET', 'test_key');
    if (getValue !== 'test_value') {
        throw new Error(`GET failed: expected 'test_value', got '${getValue}'`);
    }
    
    const exists = await redis.command('EXISTS', 'test_key');
    if (exists !== 1) {
        throw new Error(`EXISTS failed: expected 1, got ${exists}`);
    }
    
    // Test INCR
    await redis.command('SET', 'counter', '5');
    const incr1 = await redis.command('INCR', 'counter');
    if (incr1 !== 6) {
        throw new Error(`INCR failed: expected 6, got ${incr1}`);
    }
    
    const delResult = await redis.command('DEL', 'test_key', 'counter');
    if (delResult !== 2) {
        throw new Error(`DEL failed: expected 2, got ${delResult}`);
    }
    
    await runner.teardownRedis(redis);
});

// Test 3: Essential pipeline operations
runner.addTest('Essential pipeline operations', async () => {
    const redis = await runner.setupRedis();
    
    const commands = [
        ['SET', 'pipe1', 'value1'],
        ['SET', 'pipe2', 'value2'], 
        ['GET', 'pipe1'],
        ['GET', 'pipe2'],
        ['EXISTS', 'pipe1'],
        ['EXISTS', 'pipe2'],
        ['DEL', 'pipe1', 'pipe2']
    ];
    
    const results = await redis.pipeline(commands);
    
    if (results.length !== 7) {
        throw new Error(`Pipeline should return 7 results, got ${results.length}`);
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
    
    // Check EXISTS results
    if (results[4].result !== 1 || results[4].error !== null) {
        throw new Error('First EXISTS command in pipeline failed');
    }
    
    if (results[5].result !== 1 || results[5].error !== null) {
        throw new Error('Second EXISTS command in pipeline failed');
    }
    
    // Check DEL result
    if (results[6].result !== 2 || results[6].error !== null) {
        throw new Error('DEL command in pipeline failed');
    }
    
    await runner.teardownRedis(redis);
});

// Test 4: Essential hash operations integration
runner.addTest('Essential hash operations integration', async () => {
    const redis = await runner.setupRedis();
    
    // HSET -> HGET -> HEXISTS -> HLEN sequence
    const hsetResult = await redis.command('HSET', 'user:1', 'name', 'alice', 'age', '30');
    if (hsetResult < 2) {
        throw new Error('HSET should add at least 2 fields');
    }
    
    const name = await redis.command('HGET', 'user:1', 'name');
    if (name !== 'alice') {
        throw new Error(`HGET name failed: expected 'alice', got '${name}'`);
    }
    
    const age = await redis.command('HGET', 'user:1', 'age');
    if (age !== '30') {
        throw new Error(`HGET age failed: expected '30', got '${age}'`);
    }
    
    const existsName = await redis.command('HEXISTS', 'user:1', 'name');
    if (existsName !== 1) {
        throw new Error('HEXISTS for name should return 1');
    }
    
    const existsEmail = await redis.command('HEXISTS', 'user:1', 'email');
    if (existsEmail !== 0) {
        throw new Error('HEXISTS for non-existent field should return 0');
    }
    
    const hlen = await redis.command('HLEN', 'user:1');
    if (hlen !== 2) {
        throw new Error(`HLEN should return 2, got ${hlen}`);
    }
    
    await runner.teardownRedis(redis);
});

// Test 5: Essential list operations integration
runner.addTest('Essential list operations integration', async () => {
    const redis = await runner.setupRedis();
    
    // LPUSH -> LLEN sequence
    const lpush1 = await redis.command('LPUSH', 'tasks', 'task1');
    if (lpush1 !== 1) {
        throw new Error('First LPUSH should return 1');
    }
    
    const lpush2 = await redis.command('LPUSH', 'tasks', 'task2', 'task3');
    if (lpush2 !== 3) {
        throw new Error('Second LPUSH should return 3');
    }
    
    const llen = await redis.command('LLEN', 'tasks');
    if (llen !== 3) {
        throw new Error(`LLEN should return 3, got ${llen}`);
    }
    
    await runner.teardownRedis(redis);
});

// Test 6: Essential set operations integration
runner.addTest('Essential set operations integration', async () => {
    const redis = await runner.setupRedis();
    
    // SADD -> SISMEMBER -> SCARD sequence
    const sadd1 = await redis.command('SADD', 'tags', 'redis', 'wasm', 'javascript');
    if (sadd1 !== 3) {
        throw new Error('SADD should add 3 members');
    }
    
    const saddDup = await redis.command('SADD', 'tags', 'redis');
    if (saddDup !== 0) {
        throw new Error('SADD duplicate should return 0');
    }
    
    const isMember = await redis.command('SISMEMBER', 'tags', 'redis');
    if (isMember !== 1) {
        throw new Error('SISMEMBER should return 1 for existing member');
    }
    
    const notMember = await redis.command('SISMEMBER', 'tags', 'python');
    if (notMember !== 0) {
        throw new Error('SISMEMBER should return 0 for non-existing member');
    }
    
    const scard = await redis.command('SCARD', 'tags');
    if (scard !== 3) {
        throw new Error(`SCARD should return 3, got ${scard}`);
    }
    
    await runner.teardownRedis(redis);
});

// Test 7: Essential sorted set operations integration
runner.addTest('Essential sorted set operations integration', async () => {
    const redis = await runner.setupRedis();
    
    // ZADD -> ZCARD sequence
    const zadd1 = await redis.command('ZADD', 'scores', '100', 'alice', '200', 'bob');
    if (zadd1 !== 2) {
        throw new Error('ZADD should add 2 members');
    }
    
    const zadd2 = await redis.command('ZADD', 'scores', '150', 'charlie');
    if (zadd2 !== 1) {
        throw new Error('ZADD should add 1 member');
    }
    
    const zcard = await redis.command('ZCARD', 'scores');
    if (zcard !== 3) {
        throw new Error(`ZCARD should return 3, got ${zcard}`);
    }
    
    await runner.teardownRedis(redis);
});

// Test 8: Database management operations
runner.addTest('Database management operations', async () => {
    const redis = await runner.setupRedis();
    
    // Add some data
    await redis.command('SET', 'key1', 'value1');
    await redis.command('SET', 'key2', 'value2');
    await redis.command('HSET', 'hash1', 'field1', 'value1');
    
    // Test DBSIZE
    const dbsize = await redis.command('DBSIZE');
    if (dbsize < 2) { // Should have at least 2 keys (string keys)
        throw new Error(`DBSIZE should be at least 2, got ${dbsize}`);
    }
    
    // Test INFO
    const info = await redis.command('INFO');
    if (typeof info !== 'string' || info.length === 0) {
        throw new Error('INFO should return non-empty string');
    }
    
    // Test FLUSHDB
    const flushResult = await redis.command('FLUSHDB');
    if (flushResult !== 'OK') {
        throw new Error(`FLUSHDB should return 'OK', got '${flushResult}'`);
    }
    
    // Verify database is empty
    const dbsizeAfter = await redis.command('DBSIZE');
    if (dbsizeAfter !== 0) {
        throw new Error(`DBSIZE should be 0 after FLUSHDB, got ${dbsizeAfter}`);
    }
    
    await runner.teardownRedis(redis);
});

// Test 9: Concurrent essential commands
runner.addTest('Concurrent essential commands', async () => {
    const redis = await runner.setupRedis();
    
    // Create concurrent SET operations
    const setPromises = [];
    for (let i = 0; i < 20; i++) {
        setPromises.push(redis.command('SET', `concurrent_${i}`, `value_${i}`));
    }
    
    const setResults = await Promise.all(setPromises);
    
    // Verify all SET operations succeeded
    for (let i = 0; i < setResults.length; i++) {
        if (setResults[i] !== 'OK') {
            throw new Error(`Concurrent SET ${i} failed`);
        }
    }
    
    // Create concurrent GET operations
    const getPromises = [];
    for (let i = 0; i < 20; i++) {
        getPromises.push(redis.command('GET', `concurrent_${i}`));
    }
    
    const getResults = await Promise.all(getPromises);
    
    // Verify all GET operations succeeded
    for (let i = 0; i < getResults.length; i++) {
        if (getResults[i] !== `value_${i}`) {
            throw new Error(`Concurrent GET ${i} failed: expected 'value_${i}', got '${getResults[i]}'`);
        }
    }
    
    // Test concurrent EXISTS
    const existsPromises = [];
    for (let i = 0; i < 5; i++) { // Sample check
        existsPromises.push(redis.command('EXISTS', `concurrent_${i}`));
    }
    
    const existsResults = await Promise.all(existsPromises);
    for (let i = 0; i < existsResults.length; i++) {
        if (existsResults[i] !== 1) {
            throw new Error(`Concurrent EXISTS ${i} failed`);
        }
    }
    
    await runner.teardownRedis(redis);
});

// Test 10: Error handling with essential commands
runner.addTest('Error handling with essential commands', async () => {
    const redis = await runner.setupRedis();

    // Test invalid command
    try {
        await redis.command('INVALIDCOMMAND');
        throw new Error('Should have thrown an error for invalid command');
    } catch (error) {
        if (!error.message.includes('unknown command') && !error.message.includes('ERR')) {
            throw new Error(`Unexpected error message: ${error.message}`);
        }
    }

    // Test pipeline with error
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

    // Test type errors
    await redis.command('SET', 'string_key', 'string_value');
    
    try {
        await redis.command('LPUSH', 'string_key', 'item');
        throw new Error('Should have thrown WRONGTYPE error');
    } catch (error) {
        if (!error.message.includes('WRONGTYPE') && !error.message.includes('wrong kind')) {
            throw new Error(`Expected WRONGTYPE error, got: ${error.message}`);
        }
    }

    await runner.teardownRedis(redis);
});

// Test 11: Large data handling with essential commands
runner.addTest('Large data handling with essential commands', async () => {
    const redis = await runner.setupRedis();
    
    // Test large string values
    const largeValue = 'x'.repeat(5000); // 5KB string
    await redis.command('SET', 'large_key', largeValue);
    const retrievedValue = await redis.command('GET', 'large_key');
    
    if (retrievedValue !== largeValue) {
        throw new Error('Large string handling failed');
    }
    
    const exists = await redis.command('EXISTS', 'large_key');
    if (exists !== 1) {
        throw new Error('EXISTS with large key failed');
    }
    
    // Test many keys using pipeline
    const pipelineCommands = [];
    for (let i = 0; i < 100; i++) {
        pipelineCommands.push(['SET', `bulk_${i}`, `value_${i}`]);
    }
    
    const pipelineResults = await redis.pipeline(pipelineCommands);
    
    // Verify all succeeded
    for (let i = 0; i < pipelineResults.length; i++) {
        if (pipelineResults[i].result !== 'OK') {
            throw new Error(`Bulk SET ${i} failed`);
        }
    }
    
    // Verify with DBSIZE
    const dbsize = await redis.command('DBSIZE');
    if (dbsize < 100) {
        throw new Error(`Expected at least 100 keys, DBSIZE returned ${dbsize}`);
    }
    
    await runner.teardownRedis(redis);
});

// Test 12: Memory management with essential commands
runner.addTest('Memory management with essential commands', async () => {
    const redis = await runner.setupRedis();

    const initialStats = redis.getStats();
    const initialMemory = initialStats.memoryUsage;

    // Add data using essential commands
    for (let i = 0; i < 500; i++) {
        await redis.command('SET', `memory_key_${i}`, `memory_value_${i}`);
    }

    const afterSetStats = redis.getStats();
    const afterSetMemory = afterSetStats.memoryUsage;

    if (afterSetMemory <= initialMemory) {
        throw new Error('Memory usage should increase after adding data');
    }

    // Add hash data
    for (let i = 0; i < 100; i++) {
        await redis.command('HSET', `hash_${i}`, 'field1', `value_${i}`);
    }

    // Check DBSIZE
    const dbsize = await redis.command('DBSIZE');
    if (dbsize < 600) {
        throw new Error(`Expected at least 600 keys, got ${dbsize}`);
    }

    // Clean up using FLUSHDB
    await redis.command('FLUSHDB');
    
    const afterFlushStats = redis.getStats();
    runner.log(`Memory after FLUSHDB: ${afterFlushStats.memoryUsage}`);

    await runner.teardownRedis(redis);
});

// Test 13: Essential commands persistence
runner.addTest('Essential commands persistence', async () => {
    // First instance - save essential data
    const redis1 = new RedisWASM();
    await redis1.init({
        wasmPath: path.join(__dirname, '..', 'build', 'redis.js'),
        enablePersistence: true
    });
    
    // Store data using essential commands
    await redis1.command('SET', 'persist_string', 'string_value');
    await redis1.command('HSET', 'persist_hash', 'field1', 'value1');
    await redis1.command('LPUSH', 'persist_list', 'item1');
    await redis1.command('SADD', 'persist_set', 'member1');
    await redis1.command('ZADD', 'persist_zset', '10', 'zitem1');
    
    // Save and close
    await redis1.save();
    await redis1.close();
    
    // Second instance - load and verify
    const redis2 = new RedisWASM();
    await redis2.init({
        wasmPath: path.join(__dirname, '..', 'build', 'redis.js'),
        enablePersistence: true
    });
    await redis2.load();
    
    // Verify using essential commands
    const stringVal = await redis2.command('GET', 'persist_string');
    if (stringVal !== 'string_value') {
        throw new Error('String persistence failed');
    }
    
    const hashVal = await redis2.command('HGET', 'persist_hash', 'field1');
    if (hashVal !== 'value1') {
        throw new Error('Hash persistence failed');
    }
    
    const listLen = await redis2.command('LLEN', 'persist_list');
    if (listLen !== 1) {
        throw new Error('List persistence failed');
    }
    
    const setCard = await redis2.command('SCARD', 'persist_set');
    if (setCard !== 1) {
        throw new Error('Set persistence failed');
    }
    
    const zsetCard = await redis2.command('ZCARD', 'persist_zset');
    if (zsetCard !== 1) {
        throw new Error('Sorted set persistence failed');
    }
    
    // Verify with EXISTS
    const existsChecks = [
        await redis2.command('EXISTS', 'persist_string'),
        await redis2.command('EXISTS', 'persist_hash'),
        await redis2.command('EXISTS', 'persist_list'), 
        await redis2.command('EXISTS', 'persist_set'),
        await redis2.command('EXISTS', 'persist_zset')
    ];
    
    if (existsChecks.some(exists => exists !== 1)) {
        throw new Error('EXISTS check failed for persisted keys');
    }
    
    await redis2.close();
});

// Run all tests
runner.runAll().catch(err => {
    console.error('💥 Essential integration test suite failed:', err);
    process.exit(1);
});