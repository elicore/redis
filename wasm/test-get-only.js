#!/usr/bin/env node

/**
 * Simple test specifically for GET command after successful SET
 */

import ModuleFactory from './build/redis.js';

async function main() {
    console.log('Testing GET command only...\n');

    const module = await ModuleFactory();
    
    console.log('1. Initializing Redis...');
    const initResult = module._redis_init();
    console.log('Init result:', initResult);
    
    if (initResult !== 0) {
        console.error('Failed to initialize Redis');
        return;
    }
    
    console.log('2. Setting up key...');
    const setCmd = "SET test_key test_value";
    const setCmdPtr = module.allocateString(setCmd);
    const setResultPtr = module._redis_command(setCmdPtr);
    const setResult = setResultPtr ? module.UTF8ToString(setResultPtr) : null;
    console.log('SET result:', setResult);
    
    if (setResultPtr) module._free(setResultPtr);
    module.freeString(setCmdPtr);
    
    console.log('3. Testing GET command...');
    const getCmd = "GET test_key";
    const getCmdPtr = module.allocateString(getCmd);
    
    try {
        const getResultPtr = module._redis_command(getCmdPtr);
        const getResult = getResultPtr ? module.UTF8ToString(getResultPtr) : null;
        console.log('GET result:', getResult);
        
        if (getResultPtr) module._free(getResultPtr);
    } catch (error) {
        console.error('GET command failed:', error.message);
    }
    
    module.freeString(getCmdPtr);
    
    console.log('\nTest completed');
}

main().catch(console.error);