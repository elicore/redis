#!/usr/bin/env node

const ModuleFactory = require('./build/redis.js');

console.log('Loading Redis WASM module...');

async function main() {
    const RedisWasm = await ModuleFactory.default();
    console.log('Redis WASM module loaded successfully');
    
    // Initialize Redis
    console.log('Initializing Redis...');
    const init_result = RedisWasm._redis_init();
    console.log('Redis init result:', init_result);
    
    if (init_result !== 0) {
        console.error('Redis initialization failed');
        process.exit(1);
    }
    
    // Function to execute command and parse result
    function execCommand(cmd) {
        console.log(`\n=== Executing: ${cmd} ===`);
        const cmdPtr = RedisWasm.allocateString(cmd);
        const response_ptr = RedisWasm._redis_command(cmdPtr);
        RedisWasm.freeString(cmdPtr);
        
        if (!response_ptr) {
            console.error('Command returned null pointer');
            return null;
        }
        
        const response = RedisWasm.UTF8ToString(response_ptr);
        RedisWasm._free(response_ptr);
        
        console.log('Raw response:', JSON.stringify(response));
        return response;
    }
    
    // Test the dictionary fix with INCR commands
    console.log('\n=== Testing Dictionary Fix with INCR Commands ===');
    
    // Test 1: Basic INCR with new key (should work)
    console.log('\n--- Test 1: Basic INCR with new key ---');
    let response = execCommand('INCR newcounter');
    console.log('INCR newcounter response:', response);
    
    // Test 2: INCR existing key (this was failing before the fix)
    console.log('\n--- Test 2: INCR existing key ---');
    response = execCommand('INCR newcounter');
    console.log('INCR newcounter (existing) response:', response);
    
    // Test 3: Multiple INCR operations
    console.log('\n--- Test 3: Multiple INCR operations ---');
    for (let i = 0; i < 5; i++) {
        response = execCommand('INCR testcounter');
        console.log(`INCR testcounter (${i+1}) response:`, response);
    }
    
    // Test 4: Test GET to verify values
    console.log('\n--- Test 4: Verify values with GET ---');
    response = execCommand('GET newcounter');
    console.log('GET newcounter response:', response);
    
    response = execCommand('GET testcounter');
    console.log('GET testcounter response:', response);
    
    // Test 5: Test HSET/HGET to verify hash operations
    console.log('\n--- Test 5: Hash operations ---');
    response = execCommand('HSET user:1 name John');
    console.log('HSET user:1 name John response:', response);
    
    response = execCommand('HSET user:1 age 30');
    console.log('HSET user:1 age 30 response:', response);
    
    response = execCommand('HGET user:1 name');
    console.log('HGET user:1 name response:', response);
    
    response = execCommand('HGET user:1 age');
    console.log('HGET user:1 age response:', response);
    
    // Test 6: Test SET/GET to ensure no regression
    console.log('\n--- Test 6: String operations (regression test) ---');
    response = execCommand('SET testkey testvalue');
    console.log('SET testkey testvalue response:', response);
    
    response = execCommand('GET testkey');
    console.log('GET testkey response:', response);
    
    // Test 7: Test WASM dictionary test function
    console.log('\n--- Test 7: WASM Dictionary Test Function ---');
    try {
        const dict_test_result = RedisWasm._wasm_dict_test_operations();
        console.log('WASM dict test result:', dict_test_result);
        if (dict_test_result === 1) {
            console.log('✓ WASM dictionary operations test PASSED');
        } else {
            console.log('✗ WASM dictionary operations test FAILED');
        }
    } catch (e) {
        console.log('WASM dict test function not available or failed:', e.message);
    }
    
    console.log('\n=== All Tests Completed ===');
    console.log('If INCR and hash operations work without memory bounds violations,');
    console.log('the dictionary alignment fix is successful!');
}

main().catch(error => {
    console.error('Error running tests:', error);
    process.exit(1);
});