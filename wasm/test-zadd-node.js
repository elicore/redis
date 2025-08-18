#!/usr/bin/env node

// Test Redis WASM ZADD functionality in Node.js
const fs = require('fs');
const path = require('path');

// Simple test framework
class TestRunner {
    constructor() {
        this.tests = [];
        this.passed = 0;
        this.failed = 0;
    }

    test(name, fn) {
        this.tests.push({ name, fn });
    }

    async runAll() {
        console.log('🚀 Starting Redis WASM ZADD Tests...\n');
        
        for (const { name, fn } of this.tests) {
            try {
                console.log(`🧪 ${name}`);
                await fn();
                console.log(`✅ ${name} - PASSED\n`);
                this.passed++;
            } catch (error) {
                console.log(`❌ ${name} - FAILED: ${error.message}\n`);
                this.failed++;
            }
        }

        console.log(`📊 Test Results: ${this.passed} passed, ${this.failed} failed`);
        return this.failed === 0;
    }
}

// Test execution function
function executeCommand(redis, command) {
    console.log(`   Command: ${command}`);
    const result = redis._redis_command(command);
    const resultStr = String(result || '');
    console.log(`   Result: ${resultStr}`);
    return resultStr;
}

// Assertion helpers
function assertEqual(actual, expected, message) {
    if (actual !== expected) {
        throw new Error(`${message}: expected "${expected}", got "${actual}"`);
    }
}

function assertContains(text, substring, message) {
    if (!text.includes(substring)) {
        throw new Error(`${message}: "${text}" does not contain "${substring}"`);
    }
}

async function main() {
    try {
        // Load the Redis WASM module
        console.log('Loading Redis WASM module...');
        const ModuleExports = require('./build/redis.js');
        const ModuleFactory = ModuleExports.default;
        
        // Create module instance
        const redis = await ModuleFactory();
        
        console.log('Initializing Redis...');
        const initResult = redis._redis_init();
        if (initResult !== 0) {
            throw new Error('Failed to initialize Redis');
        }
        console.log('Redis initialized successfully!\n');

        // Create test runner
        const runner = new TestRunner();

        // Test 1: Basic ZADD functionality
        runner.test('Basic ZADD (listpack encoding)', async () => {
            // Clear any existing data
            executeCommand(redis, 'DEL testset');
            
            // Add first element
            let result = executeCommand(redis, 'ZADD testset 1.0 member1');
            assertContains(result, '1', 'Should add 1 new element');
            
            // Add second element
            result = executeCommand(redis, 'ZADD testset 2.0 member2');
            assertContains(result, '1', 'Should add 1 new element');
            
            // Verify cardinality
            result = executeCommand(redis, 'ZCARD testset');
            assertContains(result, '2', 'Set should contain 2 elements');
            
            // Verify range
            result = executeCommand(redis, 'ZRANGE testset 0 -1');
            assertContains(result, 'member1', 'Should contain member1');
            assertContains(result, 'member2', 'Should contain member2');
        });

        // Test 2: Score updates
        runner.test('ZADD score updates', async () => {
            executeCommand(redis, 'DEL testset2');
            executeCommand(redis, 'ZADD testset2 1.0 member1');
            
            // Update existing member score
            let result = executeCommand(redis, 'ZADD testset2 2.5 member1');
            assertContains(result, '0', 'Should return 0 for updated element');
            
            // Verify new score
            result = executeCommand(redis, 'ZSCORE testset2 member1');
            assertContains(result, '2.5', 'Score should be updated to 2.5');
        });

        // Test 3: Large set (force skiplist conversion)
        runner.test('Large set operations (skiplist encoding)', async () => {
            executeCommand(redis, 'DEL largeset');
            
            // Add many elements to force skiplist conversion
            for (let i = 0; i < 15; i++) {
                executeCommand(redis, `ZADD largeset ${i * 10} member${i}`);
            }
            
            // Verify cardinality
            let result = executeCommand(redis, 'ZCARD largeset');
            assertContains(result, '15', 'Large set should contain 15 elements');
            
            // Test range query on skiplist
            result = executeCommand(redis, 'ZRANGE largeset 0 4');
            assertContains(result, 'member0', 'Should contain member0');
            assertContains(result, 'member4', 'Should contain member4');
            
            // Test score query
            result = executeCommand(redis, 'ZSCORE largeset member10');
            assertContains(result, '100', 'member10 should have score 100');
        });

        // Test 4: ZADD options
        runner.test('ZADD options (NX, XX, CH)', async () => {
            executeCommand(redis, 'DEL optionset');
            
            // Test NX (only add if not exists)
            let result = executeCommand(redis, 'ZADD optionset NX 1.0 newmember');
            assertContains(result, '1', 'NX should add new member');
            
            result = executeCommand(redis, 'ZADD optionset NX 2.0 newmember');
            assertContains(result, '0', 'NX should not update existing member');
            
            // Test XX (only update if exists)
            result = executeCommand(redis, 'ZADD optionset XX 3.0 newmember');
            assertContains(result, '0', 'XX should update existing member but return 0');
            
            // Verify score was updated
            result = executeCommand(redis, 'ZSCORE optionset newmember');
            assertContains(result, '3', 'Score should be updated by XX');
            
            // Test CH option (return changed count)
            result = executeCommand(redis, 'ZADD optionset CH 4.0 newmember 5.0 another');
            assertContains(result, '2', 'CH should return number of changed elements');
        });

        // Test 5: ZINCRBY
        runner.test('ZINCRBY functionality', async () => {
            executeCommand(redis, 'DEL incrset');
            executeCommand(redis, 'ZADD incrset 10.0 member');
            
            // Test increment
            let result = executeCommand(redis, 'ZINCRBY incrset 5.0 member');
            assertContains(result, '15', 'Should increment score to 15');
            
            // Test increment on new member
            result = executeCommand(redis, 'ZINCRBY incrset 20.0 newmember');
            assertContains(result, '20', 'Should create new member with score 20');
            
            // Verify state
            result = executeCommand(redis, 'ZCARD incrset');
            assertContains(result, '2', 'Set should contain 2 members');
        });

        // Test 6: ZREM
        runner.test('ZREM functionality', async () => {
            executeCommand(redis, 'DEL remset');
            executeCommand(redis, 'ZADD remset 1.0 a 2.0 b 3.0 c');
            
            // Remove single element
            let result = executeCommand(redis, 'ZREM remset b');
            assertContains(result, '1', 'Should remove 1 element');
            
            // Verify cardinality
            result = executeCommand(redis, 'ZCARD remset');
            assertContains(result, '2', 'Set should contain 2 elements after removal');
            
            // Remove multiple elements
            result = executeCommand(redis, 'ZREM remset a c');
            assertContains(result, '2', 'Should remove 2 elements');
            
            // Verify set is empty
            result = executeCommand(redis, 'ZCARD remset');
            assertContains(result, '0', 'Set should be empty');
        });

        // Test 7: Memory safety stress test
        runner.test('Memory safety stress test', async () => {
            executeCommand(redis, 'DEL stressset');
            
            // Add many elements with various operations
            for (let i = 0; i < 100; i++) {
                executeCommand(redis, `ZADD stressset ${Math.random() * 100} element${i}`);
                
                if (i % 10 === 0) {
                    executeCommand(redis, `ZREM stressset element${i - 5}`);
                    executeCommand(redis, `ZINCRBY stressset 10 element${i - 2}`);
                }
            }
            
            // Verify final state is consistent
            let result = executeCommand(redis, 'ZCARD stressset');
            const count = parseInt(result.match(/\d+/)[0]);
            if (count < 80 || count > 100) {
                throw new Error(`Unexpected element count: ${count}`);
            }
            
            // Test range operations
            result = executeCommand(redis, 'ZRANGE stressset 0 9');
            assertContains(result, 'element', 'Should contain elements');
        });

        // Run all tests
        const success = await runner.runAll();
        
        if (success) {
            console.log('\n🎉 All tests passed! ZADD implementation is working correctly.');
        } else {
            console.log('\n💥 Some tests failed. Check the output above for details.');
            process.exit(1);
        }

    } catch (error) {
        console.error('❌ Test setup failed:', error.message);
        process.exit(1);
    }
}

// Run the tests
main();