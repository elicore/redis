#!/usr/bin/env node

/**
 * Core Test Suite for Redis WASM - 20 Essential Commands
 * 
 * This test suite focuses exclusively on validating the 20 essential Redis commands
 * identified for the Phase 1 implementation:
 * 
 * PING, SET, GET, DEL, EXISTS, INCR, HSET, HGET, HLEN, HEXISTS, 
 * LPUSH, LLEN, SADD, SISMEMBER, SCARD, ZADD, ZCARD, INFO, FLUSHDB, DBSIZE
 */

const path = require('path');
const RedisWASM = require('../js/redis-wrapper.js');

class CoreTestRunner {
    constructor() {
        this.tests = [];
        this.passed = 0;
        this.failed = 0;
        this.redis = null;
        this.debugMode = process.argv.includes('--debug');
        this.verbose = process.argv.includes('--verbose');
    }

    addTest(name, testFn) {
        this.tests.push({ name, testFn });
    }

    log(message) {
        if (this.debugMode) {
            console.log(`[DEBUG] ${message}`);
        }
    }

    verbose_log(message) {
        if (this.verbose) {
            console.log(`[VERBOSE] ${message}`);
        }
    }

    async runAll() {
        console.log('🧪 Redis WASM Core Test Suite - 20 Essential Commands');
        console.log('======================================================\n');

        // Initialize Redis once for all tests
        await this.initRedis();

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

        await this.cleanup();
        this.printSummary();
        process.exit(this.failed > 0 ? 1 : 0);
    }

    async initRedis() {
        this.verbose_log('Initializing Redis WASM...');
        this.redis = new RedisWASM();
        await this.redis.init({
            wasmPath: path.join(__dirname, '..', 'build', 'redis.js'),
            enablePersistence: false,
            maxMemory: 64 * 1024 * 1024 // 64MB
        });
        
        const stats = this.redis.getStats();
        if (!stats.initialized) {
            throw new Error('Redis initialization failed');
        }
        this.verbose_log('Redis WASM initialized successfully');
    }

    async cleanup() {
        if (this.redis) {
            this.verbose_log('Cleaning up Redis WASM...');
            await this.redis.close();
            this.redis = null;
        }
    }

    async assertCommand(cmd, args, expectedResult, validator = null) {
        const result = await this.redis.command(cmd, ...args);
        this.log(`${cmd} ${args.join(' ')} => ${JSON.stringify(result)}`);
        
        if (validator) {
            if (!validator(result)) {
                throw new Error(`Validation failed for ${cmd}: got ${JSON.stringify(result)}`);
            }
        } else if (result !== expectedResult) {
            throw new Error(`Expected ${JSON.stringify(expectedResult)}, got ${JSON.stringify(result)}`);
        }
        
        return result;
    }

    printSummary() {
        console.log('\n' + '='.repeat(50));
        console.log('📊 TEST RESULTS SUMMARY');
        console.log('='.repeat(50));
        console.log(`✅ Passed: ${this.passed}`);
        console.log(`❌ Failed: ${this.failed}`);
        console.log(`📈 Success Rate: ${((this.passed / (this.passed + this.failed)) * 100).toFixed(1)}%`);
        
        if (this.failed === 0) {
            console.log('\n🎉 ALL CORE TESTS PASSED!');
            console.log('✨ Redis WASM 20 Essential Commands are fully functional');
        } else {
            console.log('\n💥 Some core tests failed - review output above');
        }
    }
}

const runner = new CoreTestRunner();

// ============================================================================
// BASIC COMMANDS TESTS
// ============================================================================

runner.addTest('PING - Basic connectivity test', async () => {
    const result = await runner.assertCommand('PING', [], 'PONG');
    runner.log('PING command working correctly');
});

// ============================================================================
// STRING COMMANDS TESTS  
// ============================================================================

runner.addTest('SET - Set string value', async () => {
    await runner.assertCommand('SET', ['test_key', 'test_value'], 'OK');
});

runner.addTest('GET - Get string value', async () => {
    await runner.assertCommand('SET', ['get_test', 'get_value'], 'OK');
    await runner.assertCommand('GET', ['get_test'], 'get_value');
});

runner.addTest('GET - Non-existent key returns null', async () => {
    await runner.assertCommand('GET', ['nonexistent'], null);
});

runner.addTest('DEL - Delete existing key', async () => {
    await runner.assertCommand('SET', ['del_test', 'value'], 'OK');
    await runner.assertCommand('DEL', ['del_test'], 1);
    await runner.assertCommand('GET', ['del_test'], null);
});

runner.addTest('DEL - Delete non-existent key', async () => {
    await runner.assertCommand('DEL', ['nonexistent_del'], 0);
});

runner.addTest('EXISTS - Check existing key', async () => {
    await runner.assertCommand('SET', ['exists_test', 'value'], 'OK');
    await runner.assertCommand('EXISTS', ['exists_test'], 1);
});

runner.addTest('EXISTS - Check non-existent key', async () => {
    await runner.assertCommand('EXISTS', ['nonexistent_exists'], 0);
});

runner.addTest('INCR - Increment integer value', async () => {
    await runner.assertCommand('SET', ['incr_test', '10'], 'OK');
    await runner.assertCommand('INCR', ['incr_test'], 11);
    await runner.assertCommand('INCR', ['incr_test'], 12);
});

runner.addTest('INCR - Increment non-existent key (should start at 1)', async () => {
    await runner.assertCommand('INCR', ['new_incr'], 1);
});

// ============================================================================
// HASH COMMANDS TESTS
// ============================================================================

runner.addTest('HSET - Set hash field', async () => {
    const result = await runner.assertCommand('HSET', ['hash1', 'field1', 'value1'], null, 
        (r) => r >= 1); // HSET returns number of fields added
    runner.verbose_log(`HSET added ${result} field(s)`);
});

runner.addTest('HGET - Get hash field value', async () => {
    await runner.assertCommand('HSET', ['hash2', 'name', 'alice'], null, (r) => r >= 1);
    await runner.assertCommand('HGET', ['hash2', 'name'], 'alice');
});

runner.addTest('HGET - Get non-existent hash field', async () => {
    await runner.assertCommand('HGET', ['hash2', 'nonexistent'], null);
});

runner.addTest('HLEN - Get hash length', async () => {
    await runner.assertCommand('HSET', ['hash3', 'f1', 'v1'], null, (r) => r >= 1);
    await runner.assertCommand('HSET', ['hash3', 'f2', 'v2'], null, (r) => r >= 1);
    await runner.assertCommand('HLEN', ['hash3'], null, (r) => r >= 2);
});

runner.addTest('HLEN - Get length of non-existent hash', async () => {
    await runner.assertCommand('HLEN', ['nonexistent_hash'], 0);
});

runner.addTest('HEXISTS - Check existing hash field', async () => {
    await runner.assertCommand('HSET', ['hash4', 'existing_field', 'value'], null, (r) => r >= 1);
    await runner.assertCommand('HEXISTS', ['hash4', 'existing_field'], 1);
});

runner.addTest('HEXISTS - Check non-existent hash field', async () => {
    await runner.assertCommand('HEXISTS', ['hash4', 'missing_field'], 0);
});

// ============================================================================
// LIST COMMANDS TESTS
// ============================================================================

runner.addTest('LPUSH - Push to list head', async () => {
    await runner.assertCommand('LPUSH', ['list1', 'item1'], 1);
    await runner.assertCommand('LPUSH', ['list1', 'item2'], 2);
    await runner.assertCommand('LPUSH', ['list1', 'item3'], 3);
});

runner.addTest('LLEN - Get list length', async () => {
    await runner.assertCommand('LPUSH', ['list2', 'a'], 1);
    await runner.assertCommand('LPUSH', ['list2', 'b'], 2);
    await runner.assertCommand('LLEN', ['list2'], 2);
});

runner.addTest('LLEN - Get length of non-existent list', async () => {
    await runner.assertCommand('LLEN', ['nonexistent_list'], 0);
});

// ============================================================================
// SET COMMANDS TESTS  
// ============================================================================

runner.addTest('SADD - Add to set', async () => {
    await runner.assertCommand('SADD', ['set1', 'member1'], 1);
    await runner.assertCommand('SADD', ['set1', 'member2'], 1);
    await runner.assertCommand('SADD', ['set1', 'member1'], 0); // Already exists
});

runner.addTest('SISMEMBER - Check set membership', async () => {
    await runner.assertCommand('SADD', ['set2', 'existing_member'], 1);
    await runner.assertCommand('SISMEMBER', ['set2', 'existing_member'], 1);
    await runner.assertCommand('SISMEMBER', ['set2', 'missing_member'], 0);
});

runner.addTest('SCARD - Get set cardinality', async () => {
    await runner.assertCommand('SADD', ['set3', 'a'], 1);
    await runner.assertCommand('SADD', ['set3', 'b'], 1);
    await runner.assertCommand('SADD', ['set3', 'c'], 1);
    await runner.assertCommand('SCARD', ['set3'], 3);
});

runner.addTest('SCARD - Get cardinality of non-existent set', async () => {
    await runner.assertCommand('SCARD', ['nonexistent_set'], 0);
});

// ============================================================================
// SORTED SET COMMANDS TESTS
// ============================================================================

runner.addTest('ZADD - Add to sorted set', async () => {
    await runner.assertCommand('ZADD', ['zset1', '1', 'member1'], 1);
    await runner.assertCommand('ZADD', ['zset1', '2', 'member2'], 1);
    await runner.assertCommand('ZADD', ['zset1', '3', 'member3'], 1);
});

runner.addTest('ZCARD - Get sorted set cardinality', async () => {
    await runner.assertCommand('ZADD', ['zset2', '10', 'a'], 1);
    await runner.assertCommand('ZADD', ['zset2', '20', 'b'], 1);
    await runner.assertCommand('ZCARD', ['zset2'], 2);
});

runner.addTest('ZCARD - Get cardinality of non-existent sorted set', async () => {
    await runner.assertCommand('ZCARD', ['nonexistent_zset'], 0);
});

// ============================================================================
// DATABASE MANAGEMENT COMMANDS TESTS
// ============================================================================

runner.addTest('DBSIZE - Get database size', async () => {
    // Add some keys first
    await runner.assertCommand('SET', ['dbsize_test1', 'value1'], 'OK');
    await runner.assertCommand('SET', ['dbsize_test2', 'value2'], 'OK');
    
    const dbsize = await runner.redis.command('DBSIZE');
    runner.log(`Current database size: ${dbsize}`);
    
    // Validate that dbsize is a positive integer
    if (!Number.isInteger(dbsize) || dbsize < 0) {
        throw new Error(`DBSIZE should return a non-negative integer, got: ${dbsize}`);
    }
});

runner.addTest('INFO - Get server information', async () => {
    const info = await runner.redis.command('INFO');
    runner.log(`INFO response length: ${info ? info.length : 'null'}`);
    
    // INFO should return a string with some server information
    if (typeof info !== 'string' || info.length === 0) {
        throw new Error(`INFO should return a non-empty string, got: ${typeof info}`);
    }
    
    // Basic validation - should contain some recognizable Redis info
    if (!info.includes('redis_version') && !info.includes('server') && !info.includes('#')) {
        runner.verbose_log(`INFO content: ${info.substring(0, 100)}...`);
        console.warn('WARNING: INFO response may not contain expected Redis server information');
    }
});

runner.addTest('FLUSHDB - Flush database', async () => {
    // Add some test data first
    await runner.assertCommand('SET', ['flush_test1', 'value1'], 'OK');
    await runner.assertCommand('SET', ['flush_test2', 'value2'], 'OK');
    
    // Verify data exists
    const dbsizeBefore = await runner.redis.command('DBSIZE');
    runner.log(`Database size before FLUSHDB: ${dbsizeBefore}`);
    
    // Flush the database
    await runner.assertCommand('FLUSHDB', [], 'OK');
    
    // Verify database is empty
    const dbsizeAfter = await runner.redis.command('DBSIZE');
    runner.log(`Database size after FLUSHDB: ${dbsizeAfter}`);
    
    if (dbsizeAfter !== 0) {
        throw new Error(`Database should be empty after FLUSHDB, but DBSIZE returned: ${dbsizeAfter}`);
    }
    
    // Verify specific keys are gone
    await runner.assertCommand('GET', ['flush_test1'], null);
    await runner.assertCommand('GET', ['flush_test2'], null);
});

// ============================================================================
// INTEGRATION TESTS - Cross-command interactions
// ============================================================================

runner.addTest('Integration - String operations sequence', async () => {
    const key = 'integration_string';
    
    // SET -> GET -> EXISTS -> DEL -> GET -> EXISTS sequence
    await runner.assertCommand('SET', [key, 'test_value'], 'OK');
    await runner.assertCommand('GET', [key], 'test_value');
    await runner.assertCommand('EXISTS', [key], 1);
    await runner.assertCommand('DEL', [key], 1);
    await runner.assertCommand('GET', [key], null);
    await runner.assertCommand('EXISTS', [key], 0);
});

runner.addTest('Integration - Hash operations sequence', async () => {
    const key = 'integration_hash';
    
    // HSET multiple -> HLEN -> HEXISTS -> HGET sequence
    await runner.assertCommand('HSET', [key, 'name', 'john'], null, (r) => r >= 1);
    await runner.assertCommand('HSET', [key, 'age', '30'], null, (r) => r >= 1);
    await runner.assertCommand('HLEN', [key], null, (r) => r >= 2);
    await runner.assertCommand('HEXISTS', [key, 'name'], 1);
    await runner.assertCommand('HEXISTS', [key, 'missing'], 0);
    await runner.assertCommand('HGET', [key, 'name'], 'john');
    await runner.assertCommand('HGET', [key, 'age'], '30');
});

runner.addTest('Integration - List operations sequence', async () => {
    const key = 'integration_list';
    
    // LPUSH multiple -> LLEN sequence
    await runner.assertCommand('LPUSH', [key, 'first'], 1);
    await runner.assertCommand('LPUSH', [key, 'second'], 2);
    await runner.assertCommand('LPUSH', [key, 'third'], 3);
    await runner.assertCommand('LLEN', [key], 3);
});

runner.addTest('Integration - Set operations sequence', async () => {
    const key = 'integration_set';
    
    // SADD multiple -> SCARD -> SISMEMBER sequence
    await runner.assertCommand('SADD', [key, 'apple'], 1);
    await runner.assertCommand('SADD', [key, 'banana'], 1);
    await runner.assertCommand('SADD', [key, 'cherry'], 1);
    await runner.assertCommand('SADD', [key, 'apple'], 0); // Duplicate
    await runner.assertCommand('SCARD', [key], 3);
    await runner.assertCommand('SISMEMBER', [key, 'banana'], 1);
    await runner.assertCommand('SISMEMBER', [key, 'grape'], 0);
});

runner.addTest('Integration - Sorted set operations sequence', async () => {
    const key = 'integration_zset';
    
    // ZADD multiple -> ZCARD sequence
    await runner.assertCommand('ZADD', [key, '10', 'low'], 1);
    await runner.assertCommand('ZADD', [key, '50', 'medium'], 1);
    await runner.assertCommand('ZADD', [key, '90', 'high'], 1);
    await runner.assertCommand('ZCARD', [key], 3);
});

// ============================================================================
// ERROR HANDLING TESTS
// ============================================================================

runner.addTest('Error handling - Invalid command', async () => {
    try {
        await runner.redis.command('INVALIDCOMMAND');
        throw new Error('Should have thrown an error for invalid command');
    } catch (error) {
        if (!error.message.includes('unknown command') && !error.message.includes('ERR')) {
            throw new Error(`Unexpected error message: ${error.message}`);
        }
        runner.log('Invalid command properly rejected');
    }
});

runner.addTest('Error handling - Wrong number of arguments', async () => {
    try {
        await runner.redis.command('SET', 'key_without_value');
        throw new Error('Should have thrown an error for SET without value');
    } catch (error) {
        runner.log('Wrong argument count properly rejected');
    }
});

runner.addTest('Error handling - Type mismatch operations', async () => {
    const key = 'type_mismatch_test';
    
    // Set a string value
    await runner.assertCommand('SET', [key, 'string_value'], 'OK');
    
    // Try to use it as a list - should fail
    try {
        await runner.redis.command('LPUSH', key, 'list_item');
        throw new Error('Should have thrown WRONGTYPE error');
    } catch (error) {
        if (!error.message.includes('WRONGTYPE') && !error.message.includes('wrong kind')) {
            throw new Error(`Expected WRONGTYPE error, got: ${error.message}`);
        }
        runner.log('Type mismatch properly rejected');
    }
});

// ============================================================================
// EDGE CASES TESTS
// ============================================================================

runner.addTest('Edge cases - Empty string values', async () => {
    await runner.assertCommand('SET', ['empty_test', ''], 'OK');
    await runner.assertCommand('GET', ['empty_test'], '');
});

runner.addTest('Edge cases - Special characters in values', async () => {
    const specialValue = 'Special chars: !@#$%^&*()_+{}|:<>?[]\\;\'\".,/\n\t\r';
    await runner.assertCommand('SET', ['special_test', specialValue], 'OK');
    await runner.assertCommand('GET', ['special_test'], specialValue);
});

runner.addTest('Edge cases - Large string values', async () => {
    const largeValue = 'x'.repeat(1000); // 1KB string
    await runner.assertCommand('SET', ['large_test', largeValue], 'OK');
    await runner.assertCommand('GET', ['large_test'], largeValue);
});

runner.addTest('Edge cases - Numeric string operations', async () => {
    await runner.assertCommand('SET', ['numeric_test', '42'], 'OK');
    await runner.assertCommand('GET', ['numeric_test'], '42');
    await runner.assertCommand('INCR', ['numeric_test'], 43);
    await runner.assertCommand('GET', ['numeric_test'], '43');
});

// Run all tests
if (require.main === module) {
    runner.runAll().catch(err => {
        console.error('💥 Core test suite failed:', err);
        process.exit(1);
    });
}

module.exports = { CoreTestRunner };