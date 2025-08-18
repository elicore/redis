#!/usr/bin/env node

/**
 * Comprehensive Redis WASM Initialization Test Suite
 * Tests all aspects of the initialization process to ensure reliability
 */

const fs = require('fs');
const path = require('path');

// Load the WASM module
const wasmModulePath = path.join(__dirname, '..', 'build', 'redis.js');

async function comprehensiveInitTest() {
    console.log('=== Comprehensive Redis WASM Initialization Test ===\n');
    
    let passedTests = 0;
    let totalTests = 0;

    function test(name, condition) {
        totalTests++;
        if (condition) {
            console.log(`✅ ${name}`);
            passedTests++;
        } else {
            console.log(`❌ ${name}`);
        }
    }

    try {
        // Test 1: Module Loading
        console.log('1. Module Loading Tests');
        let createRedisModule;
        try {
            const moduleImport = await import('file://' + wasmModulePath);
            createRedisModule = moduleImport.default || moduleImport;
        } catch (e) {
            createRedisModule = require(wasmModulePath);
        }
        
        test('Module export is a function', typeof createRedisModule === 'function');
        
        const Module = await createRedisModule();
        test('Module instantiated successfully', Module !== null);
        console.log('');

        // Test 2: Function Exports
        console.log('2. Function Export Tests');
        test('redis_init exported', typeof Module._redis_init === 'function');
        test('redis_command exported', typeof Module._redis_command === 'function');
        test('redis_cleanup exported', typeof Module._redis_cleanup === 'function');
        test('malloc exported', typeof Module._malloc === 'function');
        test('free exported', typeof Module._free === 'function');
        test('lengthBytesUTF8 exported', typeof Module.lengthBytesUTF8 === 'function');
        test('stringToUTF8 exported', typeof Module.stringToUTF8 === 'function');
        test('UTF8ToString exported', typeof Module.UTF8ToString === 'function');
        console.log('');

        // Test 3: Memory Management
        console.log('3. Memory Management Tests');
        const testPtr1 = Module._malloc(100);
        test('malloc(100) returns non-zero', testPtr1 !== 0);
        Module._free(testPtr1);
        
        const testPtr2 = Module._malloc(1024);
        test('malloc(1024) returns non-zero', testPtr2 !== 0);
        Module._free(testPtr2);
        
        const testPtr3 = Module._malloc(0);
        test('malloc(0) handled gracefully', true); // Should not crash
        if (testPtr3 !== 0) Module._free(testPtr3);
        console.log('');

        // Test 4: String Utilities
        console.log('4. String Utility Tests');
        const testString = "Hello Redis WASM";
        const strLength = Module.lengthBytesUTF8(testString);
        test('lengthBytesUTF8 returns correct length', strLength === testString.length);
        
        const strPtr = Module._malloc(strLength + 1);
        Module.stringToUTF8(testString, strPtr, strLength + 1);
        const retrievedString = Module.UTF8ToString(strPtr);
        test('String round-trip works', retrievedString === testString);
        Module._free(strPtr);
        console.log('');

        // Test 5: Multiple Initialization Test
        console.log('5. Multiple Initialization Tests');
        
        // First initialization
        const result1 = Module._redis_init();
        test('First redis_init() succeeds', result1 === 0);
        
        // Cleanup
        Module._redis_cleanup();
        
        // Second initialization (testing reinitialization)
        const result2 = Module._redis_init();
        test('Second redis_init() succeeds', result2 === 0);
        console.log('');

        // Test 6: Basic Command Tests
        console.log('6. Basic Command Tests');
        
        // Test PING command
        const pingCmd = "PING";
        const pingPtr = Module._malloc(pingCmd.length + 1);
        Module.stringToUTF8(pingCmd, pingPtr, pingCmd.length + 1);
        const pingResultPtr = Module._redis_command(pingPtr);
        const pingResponse = Module.UTF8ToString(pingResultPtr);
        test('PING command works', pingResponse.includes('OK'));
        Module._free(pingResultPtr);
        Module._free(pingPtr);

        // Test SET command
        const setCmd = "SET test_key test_value";
        const setPtr = Module._malloc(setCmd.length + 1);
        Module.stringToUTF8(setCmd, setPtr, setCmd.length + 1);
        const setResultPtr = Module._redis_command(setPtr);
        const setResponse = Module.UTF8ToString(setResultPtr);
        test('SET command works', setResponse.includes('OK'));
        Module._free(setResultPtr);
        Module._free(setPtr);

        // Test GET command
        const getCmd = "GET test_key";
        const getPtr = Module._malloc(getCmd.length + 1);
        Module.stringToUTF8(getCmd, getPtr, getCmd.length + 1);
        const getResultPtr = Module._redis_command(getPtr);
        const getResponse = Module.UTF8ToString(getResultPtr);
        test('GET command retrieves value', getResponse.includes('test_value'));
        Module._free(getResultPtr);
        Module._free(getPtr);
        console.log('');

        // Test 7: Stress Test
        console.log('7. Stress Tests');
        
        let stressTestPassed = true;
        for (let i = 0; i < 100; i++) {
            const cmd = `SET stress_key_${i} stress_value_${i}`;
            const cmdPtr = Module._malloc(cmd.length + 1);
            Module.stringToUTF8(cmd, cmdPtr, cmd.length + 1);
            const resultPtr = Module._redis_command(cmdPtr);
            const response = Module.UTF8ToString(resultPtr);
            if (!response.includes('OK')) {
                stressTestPassed = false;
                break;
            }
            Module._free(resultPtr);
            Module._free(cmdPtr);
        }
        test('100 consecutive SET commands', stressTestPassed);
        console.log('');

        // Test 8: Error Handling
        console.log('8. Error Handling Tests');
        
        // Test invalid command
        const invalidCmd = "INVALIDCOMMAND arg1 arg2";
        const invalidPtr = Module._malloc(invalidCmd.length + 1);
        Module.stringToUTF8(invalidCmd, invalidPtr, invalidCmd.length + 1);
        const invalidResultPtr = Module._redis_command(invalidPtr);
        const invalidResponse = Module.UTF8ToString(invalidResultPtr);
        test('Invalid command returns error', invalidResponse.includes('ERR') || invalidResponse.includes('unknown'));
        Module._free(invalidResultPtr);
        Module._free(invalidPtr);
        console.log('');

        // Test 9: Cleanup
        console.log('9. Cleanup Tests');
        try {
            Module._redis_cleanup();
            test('Cleanup completes without error', true);
        } catch (e) {
            test('Cleanup completes without error', false);
            console.log(`   Error: ${e.message}`);
        }
        console.log('');

        // Summary
        console.log(`=== Test Summary ===`);
        console.log(`Passed: ${passedTests}/${totalTests} tests`);
        
        if (passedTests === totalTests) {
            console.log('🎉 ALL TESTS PASSED! Redis WASM initialization is fully functional.');
            process.exit(0);
        } else {
            console.log('❌ Some tests failed. Check the output above for details.');
            process.exit(1);
        }

    } catch (error) {
        console.error('❌ Test suite failed with error:', error);
        console.error(error.stack);
        process.exit(1);
    }
}

// Run the comprehensive test
comprehensiveInitTest().catch(err => {
    console.error('❌ Test suite failed:', err);
    process.exit(1);
});