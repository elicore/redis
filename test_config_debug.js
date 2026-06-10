// Test script to check proto_max_bulk_len configuration in WASM
const Module = require('./wasm/build/redis.js');

Module.onRuntimeInitialized = () => {
    console.log("WASM Redis module initialized");
    
    try {
        // Initialize Redis
        const initResult = Module.ccall('redis_init', 'number', [], []);
        console.log(`Redis init result: ${initResult}`);
        
        // Check configuration values
        const configDebug = Module.ccall('redis_config_debug', null, [], []);
        
        const getProtoMaxBulkLen = Module.ccall('redis_config_get_proto_max_bulk_len', 'number', [], []);
        console.log(`Direct config value: ${getProtoMaxBulkLen}`);
        
        // Test APPEND operation with the current config
        console.log('\n--- Testing APPEND operation ---');
        const appendResult = Module.ccall('redis_command', 'string', ['string'], ['APPEND testkey "Hello World"']);
        console.log(`APPEND result: ${appendResult}`);
        
        const getResult = Module.ccall('redis_command', 'string', ['string'], ['GET testkey']);
        console.log(`GET result: ${getResult}`);
        
    } catch (error) {
        console.error(`Error: ${error.message}`);
    }
};