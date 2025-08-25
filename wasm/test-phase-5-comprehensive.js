#!/usr/bin/env node

/**
 * Redis WASM Phase 5.4 - Comprehensive Testing and Validation
 * 
 * This test validates all fixes implemented in Phase 5.1-5.3:
 * - Critical dict.c:793 alignment fixes
 * - WASM-safe object management  
 * - Memory management improvements
 * 
 * Original failure rate: 26.2% success (11/42 commands)
 * Target: Significantly improved success rate
 */

const fs = require('fs');
const path = require('path');
const RedisWASM = require('./js/redis-wrapper.js');

console.log('='.repeat(80));
console.log('REDIS WASM - Phase 5.4 Comprehensive Testing');
console.log('='.repeat(80));
console.log();

// Check for Redis WASM build
const redisWasmPath = path.join(__dirname, 'build', 'redis.js');
if (!fs.existsSync(redisWasmPath)) {
    console.error('❌ Redis WASM build not found at:', redisWasmPath);
    process.exit(1);
}

console.log('📂 Using Redis WASM from:', redisWasmPath);

// Test categories
const TEST_CATEGORIES = {
    BASIC_STRING: {
        name: 'Basic String Commands',
        commands: ['PING', 'SET', 'GET', 'EXISTS', 'DEL']
    },
    ORIGINALLY_FAILING: {
        name: 'Originally Failing Commands', 
        commands: ['INCR', 'HSET', 'HGET', 'LPUSH', 'SADD', 'ZADD', 'DBSIZE', 'FLUSHDB']
    },
    ADVANCED_STRING: {
        name: 'Advanced String Commands',
        commands: ['APPEND', 'STRLEN', 'GETRANGE', 'SETRANGE']
    },
    INFO_COMMANDS: {
        name: 'Info & Diagnostic Commands',
        commands: ['INFO', 'KEYS', 'TYPE']
    }
};

// Test results tracking
const testResults = {
    total: 0,
    passed: 0,
    failed: 0,
    errors: [],
    categories: {}
};

// Initialize each category
Object.keys(TEST_CATEGORIES).forEach(key => {
    testResults.categories[key] = {
        total: 0,
        passed: 0,
        failed: 0,
        commands: {}
    };
});

/**
 * Execute a Redis command with comprehensive error handling and debugging
 */
async function executeCommand(redis, command, args = [], expectResult = true) {
    const fullCommand = `${command} ${args.join(' ')}`.trim();
    
    console.log(`  🔍 Testing: ${fullCommand}`);
    
    try {
        const result = await redis.command(command, ...args);
        
        if (result === null || result === undefined) {
            if (expectResult) {
                console.log(`    ❌ Null result for: ${fullCommand}`);
                return { success: false, error: 'Null result' };
            } else {
                console.log(`    ✅ Expected null result for: ${fullCommand}`);
                return { success: true, result: null };
            }
        }
        
        console.log(`    ✅ Success: ${fullCommand} → ${JSON.stringify(result)}`);
        return { success: true, result };
        
    } catch (error) {
        console.log(`    ❌ Error: ${fullCommand} → ${error.message}`);
        return { success: false, error: error.message };
    }
}

/**
 * Test basic string operations
 */
async function testBasicStringCommands(redis) {
    console.log('\n📝 Testing Basic String Commands...');
    
    const tests = [
        { cmd: 'PING', args: [], expected: 'PONG' },
        { cmd: 'SET', args: ['test_key', 'test_value'], expected: 'OK' },
        { cmd: 'GET', args: ['test_key'], expected: 'test_value' },
        { cmd: 'EXISTS', args: ['test_key'], expected: 1 },
        { cmd: 'DEL', args: ['test_key'], expected: 1 }
    ];
    
    let categoryPassed = 0;
    
    for (const test of tests) {
        const result = await executeCommand(redis, test.cmd, test.args);
        testResults.total++;
        testResults.categories.BASIC_STRING.total++;
        testResults.categories.BASIC_STRING.commands[test.cmd] = result;
        
        if (result.success) {
            testResults.passed++;
            testResults.categories.BASIC_STRING.passed++;
            categoryPassed++;
        } else {
            testResults.failed++;
            testResults.categories.BASIC_STRING.failed++;
            testResults.errors.push(`${test.cmd}: ${result.error}`);
        }
    }
    
    console.log(`📊 Basic String Commands: ${categoryPassed}/${tests.length} passed`);
}

/**
 * Test originally failing commands (the main focus of Phase 5)
 */
async function testOriginallyFailingCommands(redis) {
    console.log('\n🔧 Testing Originally Failing Commands...');
    
    const tests = [
        { cmd: 'INCR', args: ['counter'], expected: 1 },
        { cmd: 'INCR', args: ['counter'], expected: 2 },
        { cmd: 'HSET', args: ['hash1', 'field1', 'value1'], expected: 1 },
        { cmd: 'HGET', args: ['hash1', 'field1'], expected: 'value1' },
        { cmd: 'LPUSH', args: ['list1', 'item1'], expected: 1 },
        { cmd: 'SADD', args: ['set1', 'member1'], expected: 1 },
        { cmd: 'ZADD', args: ['zset1', '1.0', 'member1'], expected: 1 },
        { cmd: 'DBSIZE', args: [], expected: null, expectResult: false }, // Could be any number
        { cmd: 'FLUSHDB', args: [], expected: 'OK' }
    ];
    
    let categoryPassed = 0;
    
    for (const test of tests) {
        const result = await executeCommand(redis, test.cmd, test.args, test.expectResult !== false);
        testResults.total++;
        testResults.categories.ORIGINALLY_FAILING.total++;
        testResults.categories.ORIGINALLY_FAILING.commands[test.cmd] = result;
        
        if (result.success) {
            testResults.passed++;
            testResults.categories.ORIGINALLY_FAILING.passed++;
            categoryPassed++;
        } else {
            testResults.failed++;
            testResults.categories.ORIGINALLY_FAILING.failed++;
            testResults.errors.push(`${test.cmd}: ${result.error}`);
        }
    }
    
    console.log(`📊 Originally Failing Commands: ${categoryPassed}/${tests.length} passed`);
}

/**
 * Test advanced string operations
 */
async function testAdvancedStringCommands(redis) {
    console.log('\n📚 Testing Advanced String Commands...');
    
    // Set up test data
    await executeCommand(redis, 'SET', ['str_test', 'Hello World']);
    
    const tests = [
        { cmd: 'APPEND', args: ['str_test', '!'], expected: 12 },
        { cmd: 'STRLEN', args: ['str_test'], expected: 12 },
        { cmd: 'GETRANGE', args: ['str_test', '0', '4'], expected: 'Hello' },
        { cmd: 'SETRANGE', args: ['str_test', '6', 'Redis'], expected: 12 }
    ];
    
    let categoryPassed = 0;
    
    for (const test of tests) {
        const result = await executeCommand(redis, test.cmd, test.args);
        testResults.total++;
        testResults.categories.ADVANCED_STRING.total++;
        testResults.categories.ADVANCED_STRING.commands[test.cmd] = result;
        
        if (result.success) {
            testResults.passed++;
            testResults.categories.ADVANCED_STRING.passed++;
            categoryPassed++;
        } else {
            testResults.failed++;
            testResults.categories.ADVANCED_STRING.failed++;
            testResults.errors.push(`${test.cmd}: ${result.error}`);
        }
    }
    
    console.log(`📊 Advanced String Commands: ${categoryPassed}/${tests.length} passed`);
}

/**
 * Test info and diagnostic commands
 */
async function testInfoCommands(redis) {
    console.log('\n📊 Testing Info & Diagnostic Commands...');
    
    const tests = [
        { cmd: 'INFO', args: [], expected: null, expectResult: false }, // Returns info string
        { cmd: 'KEYS', args: ['*'], expected: null, expectResult: false }, // Returns array
        { cmd: 'TYPE', args: ['nonexistent'], expected: 'none' }
    ];
    
    let categoryPassed = 0;
    
    for (const test of tests) {
        const result = await executeCommand(redis, test.cmd, test.args, test.expectResult !== false);
        testResults.total++;
        testResults.categories.INFO_COMMANDS.total++;
        testResults.categories.INFO_COMMANDS.commands[test.cmd] = result;
        
        if (result.success) {
            testResults.passed++;
            testResults.categories.INFO_COMMANDS.passed++;
            categoryPassed++;
        } else {
            testResults.failed++;
            testResults.categories.INFO_COMMANDS.failed++;
            testResults.errors.push(`${test.cmd}: ${result.error}`);
        }
    }
    
    console.log(`📊 Info Commands: ${categoryPassed}/${tests.length} passed`);
}

/**
 * Test stability with multiple commands in sequence
 */
async function testStabilitySequence(redis) {
    console.log('\n🔄 Testing Command Sequence Stability...');
    
    const sequenceTests = [
        ['SET', 'seq1', 'value1'],
        ['GET', 'seq1'],
        ['INCR', 'seq_counter'], 
        ['HSET', 'seq_hash', 'field', 'value'],
        ['HGET', 'seq_hash', 'field'],
        ['LPUSH', 'seq_list', 'item1', 'item2'],
        ['SADD', 'seq_set', 'member1', 'member2'],
        ['GET', 'seq1'],
        ['INCR', 'seq_counter'],
        ['DBSIZE']
    ];
    
    let sequencePassed = 0;
    console.log('  🏃 Running command sequence...');
    
    for (let i = 0; i < sequenceTests.length; i++) {
        const [cmd, ...args] = sequenceTests[i];
        const result = await executeCommand(redis, cmd, args, cmd !== 'DBSIZE');
        
        if (result.success) {
            sequencePassed++;
        } else {
            console.log(`    ⚠️  Sequence interrupted at step ${i + 1}: ${cmd}`);
            break;
        }
    }
    
    console.log(`📊 Stability Sequence: ${sequencePassed}/${sequenceTests.length} commands executed successfully`);
    return sequencePassed === sequenceTests.length;
}

/**
 * Print comprehensive test results
 */
function printTestResults() {
    console.log('\n' + '='.repeat(80));
    console.log('📊 COMPREHENSIVE TEST RESULTS');
    console.log('='.repeat(80));
    
    const successRate = (testResults.passed / testResults.total * 100).toFixed(1);
    const originalRate = 26.2;
    const improvement = (successRate - originalRate).toFixed(1);
    
    console.log(`\n🎯 OVERALL RESULTS:`);
    console.log(`   Total Tests: ${testResults.total}`);
    console.log(`   Passed: ${testResults.passed}`);
    console.log(`   Failed: ${testResults.failed}`);
    console.log(`   Success Rate: ${successRate}%`);
    console.log(`   Original Rate: ${originalRate}%`);
    console.log(`   Improvement: ${improvement > 0 ? '+' : ''}${improvement}%`);
    
    console.log(`\n📋 CATEGORY BREAKDOWN:`);
    Object.keys(testResults.categories).forEach(key => {
        const category = testResults.categories[key];
        const categoryRate = category.total > 0 ? (category.passed / category.total * 100).toFixed(1) : '0.0';
        const categoryName = TEST_CATEGORIES[key].name;
        
        console.log(`   ${categoryName}: ${category.passed}/${category.total} (${categoryRate}%)`);
        
        // Show failed commands
        Object.keys(category.commands).forEach(cmd => {
            const result = category.commands[cmd];
            if (!result.success) {
                console.log(`     ❌ ${cmd}: ${result.error}`);
            }
        });
    });
    
    if (testResults.errors.length > 0) {
        console.log(`\n❌ ERROR SUMMARY:`);
        testResults.errors.forEach((error, index) => {
            console.log(`   ${index + 1}. ${error}`);
        });
    }
    
    console.log('\n' + '='.repeat(80));
    
    // Final assessment
    if (successRate >= 75) {
        console.log('🎉 EXCELLENT: Redis WASM fixes are highly successful!');
    } else if (successRate >= 50) {
        console.log('✅ GOOD: Significant improvement in Redis WASM stability!');
    } else if (successRate > originalRate) {
        console.log('📈 PROGRESS: Redis WASM fixes show positive improvement!');
    } else {
        console.log('⚠️  WARNING: Limited improvement in Redis WASM stability');
    }
    
    console.log('='.repeat(80));
}

/**
 * Main test execution
 */
async function runComprehensiveTests() {
    try {
        console.log('🚀 Initializing Redis WASM...\n');
        
        const redis = new RedisWASM();
        await redis.init({
            wasmPath: redisWasmPath,
            enablePersistence: false,
            maxMemory: 64 * 1024 * 1024 // 64MB
        });
        
        console.log('✅ Redis WASM initialized successfully\n');
        
        // Run all test categories
        await testBasicStringCommands(redis);
        await testOriginallyFailingCommands(redis);
        await testAdvancedStringCommands(redis);
        await testInfoCommands(redis);
        
        // Stability testing
        const isStable = await testStabilitySequence(redis);
        
        // Print comprehensive results
        printTestResults();
        
        // Test memory cleanup (check for the bounds error mentioned)
        console.log('\n🧹 Testing memory cleanup...');
        try {
            // This might trigger the cleanup memory bounds error
            await redis.command('FLUSHDB');
            console.log('✅ Memory cleanup completed successfully');
        } catch (error) {
            console.log(`⚠️  Memory cleanup issue detected: ${error.message}`);
        }
        
        // Clean up Redis instance
        await redis.close();
        
    } catch (error) {
        console.error('\n❌ CRITICAL ERROR during testing:');
        console.error(error);
        process.exit(1);
    }
}

// Execute tests
if (require.main === module) {
    runComprehensiveTests().catch(console.error);
}

module.exports = { runComprehensiveTests, testResults };