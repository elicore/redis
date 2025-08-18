#!/usr/bin/env node

/**
 * Debug specific Redis initialization steps
 */

const fs = require('fs');
const path = require('path');

// Load the WASM module
const wasmModulePath = path.join(__dirname, '..', 'build', 'redis.js');

async function debugRedisInit() {
    try {
        console.log('Loading Redis WASM module...');
        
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

        // Check if redis_init function exists and can be called
        console.log('\n=== Checking Function Availability ===');
        console.log('redis_init type:', typeof Module._redis_init);
        console.log('redis_command type:', typeof Module._redis_command);
        console.log('malloc type:', typeof Module._malloc);
        console.log('free type:', typeof Module._free);
        
        if (typeof Module._redis_init !== 'function') {
            console.error('redis_init is not a function!');
            return;
        }

        // Try calling redis_init directly
        console.log('\n=== Testing Direct Function Call ===');
        try {
            console.log('Calling Module._redis_init()...');
            const result = Module._redis_init();
            console.log('✓ redis_init returned:', result);
            
            if (result === 0) {
                console.log('✓ Redis initialization succeeded');
            } else {
                console.log('✗ Redis initialization failed with code:', result);
            }
        } catch (error) {
            console.error('✗ Exception during redis_init:', error);
            console.error('Error stack:', error.stack);
        }

        // Test a simple command
        console.log('\n=== Testing Simple Command ===');
        try {
            const pingCommand = 'PING';
            const pingPtr = Module._malloc(pingCommand.length + 1);
            Module.stringToUTF8(pingCommand, pingPtr, pingCommand.length + 1);
            const pingResult = Module._redis_command(pingPtr);
            const pingResponse = Module.UTF8ToString(pingResult);
            console.log('PING response:', pingResponse);
            Module._free(pingResult);
            Module._free(pingPtr);
        } catch (error) {
            console.error('✗ Command test failed:', error);
        }

        // Cleanup
        console.log('\n=== Cleanup ===');
        try {
            Module._redis_cleanup();
            console.log('✓ Redis cleanup completed');
        } catch (e) {
            console.error('✗ Redis cleanup failed:', e.message);
        }

    } catch (error) {
        console.error('❌ Test failed with error:', error);
        console.error(error.stack);
        process.exit(1);
    }
}

// Run the test
debugRedisInit().catch(err => {
    console.error('❌ Test failed:', err);
    process.exit(1);
});