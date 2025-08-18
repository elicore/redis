#!/usr/bin/env node

/**
 * Detailed Redis WASM initialization diagnostic tool
 * Isolates each initialization step to pinpoint the exact failure
 */

const fs = require('fs');
const path = require('path');

// Load the WASM module
const wasmModulePath = path.join(__dirname, '..', 'build', 'redis.js');

async function detailedDiagnostic() {
    try {
        console.log('=== Redis WASM Detailed Initialization Diagnostic ===\n');
        
        console.log('1. Loading Redis WASM module...');
        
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
                throw new Error('Module export is not a function');
            }
        }
        
        // Initialize the module
        const Module = await createRedisModule({
            onRuntimeInitialized: function() {
                console.log('   ✓ Runtime initialized successfully');
            }
        });

        console.log('   ✓ Module loaded successfully\n');

        // 2. Check function availability
        console.log('2. Checking critical function availability...');
        const requiredFunctions = [
            '_redis_init', '_redis_command', '_redis_cleanup',
            '_malloc', '_free', 
            // Critical Redis internal functions that might be missing
            '_createSharedObjects', '_populateCommandTable',
            '_dictCreate', '_kvstoreCreate', '_ebCreate'
        ];
        
        for (const funcName of requiredFunctions) {
            const funcType = typeof Module[funcName];
            console.log(`   ${funcName}: ${funcType}`);
            if (funcType !== 'function' && funcType !== 'undefined') {
                console.log(`   ⚠️  ${funcName} is not a function!`);
            }
        }
        console.log('');

        // 3. Test memory allocation first
        console.log('3. Testing basic memory allocation...');
        try {
            const testPtr = Module._malloc(1024);
            if (testPtr === 0) {
                throw new Error('malloc returned null pointer');
            }
            console.log(`   ✓ malloc(1024) returned: 0x${testPtr.toString(16)}`);
            Module._free(testPtr);
            console.log('   ✓ free() completed successfully');
        } catch (error) {
            console.log(`   ✗ Memory allocation test failed: ${error.message}`);
            return;
        }
        console.log('');

        // 4. Check if we can access the server global variable
        console.log('4. Testing server global access...');
        try {
            // Try to find the server symbol
            const serverPtr = Module.getValue ? Module.getValue(Module._main, 'i32') : 'getValue not available';
            console.log(`   Server access test: ${typeof serverPtr}`);
        } catch (error) {
            console.log(`   ⚠️  Server global access test: ${error.message}`);
        }
        console.log('');

        // 5. Test individual initialization steps
        console.log('5. Testing individual initialization components...');
        
        // Test if createSharedObjects is available and callable
        if (typeof Module._createSharedObjects === 'function') {
            console.log('   Testing createSharedObjects()...');
            try {
                Module._createSharedObjects();
                console.log('   ✓ createSharedObjects() completed');
            } catch (error) {
                console.log(`   ✗ createSharedObjects() failed: ${error.message}`);
            }
        } else {
            console.log('   ⚠️  createSharedObjects() not available as exported function');
        }

        // Test if populateCommandTable is available and callable
        if (typeof Module._populateCommandTable === 'function') {
            console.log('   Testing populateCommandTable()...');
            try {
                Module._populateCommandTable();
                console.log('   ✓ populateCommandTable() completed');
            } catch (error) {
                console.log(`   ✗ populateCommandTable() failed: ${error.message}`);
                console.log(`   Error stack: ${error.stack}`);
            }
        } else {
            console.log('   ⚠️  populateCommandTable() not available as exported function');
        }
        console.log('');

        // 6. Now try the full redis_init with detailed logging
        console.log('6. Testing full redis_init() with error catching...');
        try {
            console.log('   Calling Module._redis_init()...');
            const result = Module._redis_init();
            console.log(`   redis_init() returned: ${result}`);
            
            if (result === 0) {
                console.log('   ✓ Redis initialization succeeded!');
                
                // Test a simple command if init succeeded
                console.log('   Testing PING command...');
                try {
                    const pingCommand = 'PING';
                    const pingPtr = Module._malloc(pingCommand.length + 1);
                    Module.stringToUTF8(pingCommand, pingPtr, pingCommand.length + 1);
                    const pingResult = Module._redis_command(pingPtr);
                    const pingResponse = Module.UTF8ToString(pingResult);
                    console.log(`   PING response: "${pingResponse}"`);
                    Module._free(pingResult);
                    Module._free(pingPtr);
                } catch (cmdError) {
                    console.log(`   ✗ PING command failed: ${cmdError.message}`);
                }
                
            } else {
                console.log(`   ✗ Redis initialization failed with code: ${result}`);
            }
        } catch (error) {
            console.log(`   ✗ Exception during redis_init: ${error.message}`);
            console.log(`   Error type: ${error.constructor.name}`);
            console.log(`   Error stack: ${error.stack}`);
            
            // Try to get more detailed error information
            if (error.message.includes('signature mismatch')) {
                console.log('\n   🔍 Function signature mismatch detected!');
                console.log('   This usually means:');
                console.log('   - A function pointer is null/undefined');
                console.log('   - Wrong function signature in WASM export');
                console.log('   - Missing function implementation');
            }
            
            if (error.message.includes('memory access out of bounds')) {
                console.log('\n   🔍 Memory access violation detected!');
                console.log('   This usually means:');
                console.log('   - Accessing uninitialized memory');
                console.log('   - Buffer overflow/underflow');
                console.log('   - Using freed memory');
            }
        }
        console.log('');

        // 7. Cleanup test
        console.log('7. Testing cleanup...');
        try {
            if (typeof Module._redis_cleanup === 'function') {
                Module._redis_cleanup();
                console.log('   ✓ Redis cleanup completed');
            } else {
                console.log('   ⚠️  redis_cleanup not available');
            }
        } catch (e) {
            console.log(`   ✗ Redis cleanup failed: ${e.message}`);
        }

        console.log('\n=== Diagnostic Complete ===');

    } catch (error) {
        console.error('❌ Diagnostic failed with error:', error);
        console.error(error.stack);
        process.exit(1);
    }
}

// Run the diagnostic
detailedDiagnostic().catch(err => {
    console.error('❌ Diagnostic failed:', err);
    process.exit(1);
});