#!/usr/bin/env node

/**
 * Test Redis initialization and basic commands
 */

const fs = require('fs');
const path = require('path');

// Load the WASM module
const wasmModulePath = path.join(__dirname, '..', 'build', 'redis.js');

async function testRedisInit() {
    try {
        console.log('Loading Redis WASM module...');
        
        // Try to import the module dynamically
        let createRedisModule;
        try {
            const moduleImport = await import('file://' + wasmModulePath);
            createRedisModule = moduleImport.default || moduleImport;
        } catch (e) {
            createRedisModule = require(wasmModulePath);
        }
        
        if (typeof createRedisModule !== 'function') {
            if (createRedisModule && typeof createRedisModule.default === 'function') {
                createRedisModule = createRedisModule.default;
            } else {
                throw new Error('Module export is not a function: ' + typeof createRedisModule);
            }
        }
        
        // Initialize the module
        const Module = await createRedisModule({
            onRuntimeInitialized: function() {
                console.log('Runtime initialized successfully');
            }
        });

        console.log('✓ Module loaded successfully');

        // Test Redis initialization
        console.log('\n=== Testing Redis Initialization ===');
        try {
            const initResult = Module._redis_init();
            console.log('✓ Redis initialization result:', initResult);
            
            if (initResult === 0) { // C_OK is 0
                console.log('✓ Redis initialized successfully');
            } else {
                console.log('✗ Redis initialization returned error code:', initResult);
                return;
            }
        } catch (e) {
            console.error('✗ Redis initialization failed:', e.message);
            return;
        }

        // Test basic Redis commands
        console.log('\n=== Testing Basic Redis Commands ===');
        
        try {
            // Test SET command
            console.log('Testing SET command...');
            const setCommand = 'SET mykey "Hello, Redis WASM!"';
            const setPtr = Module._malloc(setCommand.length + 1);
            Module.stringToUTF8(setCommand, setPtr, setCommand.length + 1);
            const setResult = Module._redis_command(setPtr);
            const setResponse = Module.UTF8ToString(setResult);
            console.log('SET response:', setResponse);
            Module._free(setResult);
            Module._free(setPtr);
            
            // Test GET command
            console.log('Testing GET command...');
            const getCommand = 'GET mykey';
            const getPtr = Module._malloc(getCommand.length + 1);
            Module.stringToUTF8(getCommand, getPtr, getCommand.length + 1);
            const getResult = Module._redis_command(getPtr);
            const getResponse = Module.UTF8ToString(getResult);
            console.log('GET response:', getResponse);
            Module._free(getResult);
            Module._free(getPtr);
            
            // Test PING command
            console.log('Testing PING command...');
            const pingCommand = 'PING';
            const pingPtr = Module._malloc(pingCommand.length + 1);
            Module.stringToUTF8(pingCommand, pingPtr, pingCommand.length + 1);
            const pingResult = Module._redis_command(pingPtr);
            const pingResponse = Module.UTF8ToString(pingResult);
            console.log('PING response:', pingResponse);
            Module._free(pingResult);
            Module._free(pingPtr);
            
        } catch (e) {
            console.error('✗ Command execution failed:', e.message);
        }

        // Test memory usage
        console.log('\n=== Testing Memory Usage ===');
        try {
            const memUsage = Module._redis_memory_usage();
            console.log('✓ Memory usage:', memUsage, 'bytes');
        } catch (e) {
            console.error('✗ Memory usage check failed:', e.message);
        }

        // Cleanup
        console.log('\n=== Cleanup ===');
        try {
            Module._redis_cleanup();
            console.log('✓ Redis cleanup completed');
        } catch (e) {
            console.error('✗ Redis cleanup failed:', e.message);
        }

        console.log('\n🎉 Redis WASM initialization and command tests completed!');

    } catch (error) {
        console.error('❌ Test failed with error:', error);
        console.error(error.stack);
        process.exit(1);
    }
}

// Run the test
testRedisInit().catch(err => {
    console.error('❌ Test failed:', err);
    process.exit(1);
});