const Module = require('./wasm/build/redis.js');

console.log("Starting WASM test...");

Module.onRuntimeInitialized = () => {
    console.log("WASM module loaded successfully");
    
    // Initialize Redis
    try {
        const initResult = Module.ccall('redis_init', 'number', [], []);
        console.log("Redis init result:", initResult);
        
        // Get configuration
        const protoMaxBulkLen = Module.ccall('redis_config_get_proto_max_bulk_len', 'number', [], []);
        console.log("proto_max_bulk_len =", protoMaxBulkLen);
        
        const expectedValue = 512 * 1024 * 1024;
        console.log("Expected value =", expectedValue);
        console.log("Values match =", protoMaxBulkLen === expectedValue);
        
        process.exit(0);
    } catch (error) {
        console.error("Error:", error);
        process.exit(1);
    }
};

setTimeout(() => {
    console.log("Timeout reached, exiting");
    process.exit(1);
}, 5000);