// Test script to check proto_max_bulk_len configuration in WASM
const Module = require('./wasm/build/redis.js');

Module.onRuntimeInitialized = () => {
    console.log("WASM Redis module initialized");
    
    // Test proto_max_bulk_len value
    const configTest = Module.cwrap('redis_config_get_proto_max_bulk_len', 'number', []);
    
    try {
        const protoMaxBulkLen = configTest();
        const expectedValue = 512 * 1024 * 1024; // 512MB
        
        console.log(`Current proto_max_bulk_len: ${protoMaxBulkLen}`);
        console.log(`Expected proto_max_bulk_len: ${expectedValue}`);
        console.log(`Values match: ${protoMaxBulkLen === expectedValue ? 'YES' : 'NO'}`);
        
        // Also test a simple APPEND operation
        const appendTest = Module.cwrap('redis_command_append', 'string', ['string', 'string', 'string']);
        
        try {
            const result = appendTest('testkey', 'Hello', ' World');
            console.log(`APPEND test result: ${result}`);
        } catch (error) {
            console.log(`APPEND test failed: ${error.message}`);
        }
        
    } catch (error) {
        console.log(`Config test failed: ${error.message}`);
    }
};