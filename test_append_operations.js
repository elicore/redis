const moduleExports = require('./wasm/build/redis.js');
const ModuleFactory = moduleExports.default || moduleExports;

const timeout = setTimeout(() => {
    console.error('Timeout after 10 seconds');
    process.exit(1);
}, 10000);

const modulePromise = ModuleFactory();

modulePromise.then((module) => {
    console.log('=== Testing APPEND/SETRANGE Operations ===');
    
    try {
        // Initialize Redis
        const initResult = module.ccall('redis_init', 'number', [], []);
        console.log(`Redis init result: ${initResult}`);
        
        // Verify configuration
        const protoMaxBulkLen = module.ccall('redis_config_get_proto_max_bulk_len', 'number', [], []);
        const protoMaxBulkLenNumber = typeof protoMaxBulkLen === 'bigint' ? Number(protoMaxBulkLen) : protoMaxBulkLen;
        const expectedValue = 512 * 1024 * 1024;
        
        console.log(`proto_max_bulk_len = ${protoMaxBulkLenNumber} (expected: ${expectedValue})`);
        console.log(`Configuration correct: ${protoMaxBulkLenNumber === expectedValue ? '✅ YES' : '❌ NO'}`);
        
        console.log('\n--- Test 1: Basic APPEND operations ---');
        
        // Test SET first
        console.log('SET testkey "Hello"');
        const setResult = module.ccall('redis_command', 'string', ['string'], ['SET testkey "Hello"']);
        console.log(`SET result: ${setResult}`);
        
        // Test APPEND
        console.log('APPEND testkey " World"');
        const appendResult = module.ccall('redis_command', 'string', ['string'], ['APPEND testkey " World"']);
        console.log(`APPEND result: ${appendResult}`);
        
        // Test GET to verify
        console.log('GET testkey');
        const getResult = module.ccall('redis_command', 'string', ['string'], ['GET testkey']);
        console.log(`GET result: ${getResult}`);
        
        console.log('\n--- Test 2: SETRANGE operations ---');
        
        // Test SETRANGE
        console.log('SETRANGE testkey 6 "Redis"');
        const setrangeResult = module.ccall('redis_command', 'string', ['string'], ['SETRANGE testkey 6 "Redis"']);
        console.log(`SETRANGE result: ${setrangeResult}`);
        
        // Test GET again
        console.log('GET testkey');
        const getResult2 = module.ccall('redis_command', 'string', ['string'], ['GET testkey']);
        console.log(`GET result: ${getResult2}`);
        
        console.log('\n--- Test 3: Large string test ---');
        
        // Create a moderately large string (1MB)
        const largeString = 'A'.repeat(1024 * 1024); // 1MB
        console.log(`SET bigstring "${largeString.substring(0, 20)}..." (${largeString.length} chars)`);
        const setBigResult = module.ccall('redis_command', 'string', ['string'], [`SET bigstring "${largeString}"`]);
        console.log(`SET big result: ${setBigResult}`);
        
        // Test APPEND to large string
        console.log('APPEND bigstring " SUFFIX"');
        const appendBigResult = module.ccall('redis_command', 'string', ['string'], ['APPEND bigstring " SUFFIX"']);
        console.log(`APPEND big result: ${appendBigResult}`);
        
        console.log('\n✅ All tests completed successfully!');
        
        clearTimeout(timeout);
        process.exit(0);
        
    } catch (error) {
        console.error("❌ Error during execution:", error);
        clearTimeout(timeout);
        process.exit(1);
    }
}).catch((error) => {
    console.error('❌ Module promise rejected:', error);
    clearTimeout(timeout);
    process.exit(1);
});