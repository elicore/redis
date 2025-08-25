#!/usr/bin/env node

/**
 * Simple test specifically for INCR command
 */

import ModuleFactory from './build/redis.js';

async function main() {
    console.log('Testing INCR command directly...\n');

    const module = await ModuleFactory();
    
    console.log('1. Initializing Redis...');
    const initResult = module._redis_init();
    console.log('Init result:', initResult);
    
    if (initResult !== 0) {
        console.error('Failed to initialize Redis');
        return;
    }
    
    console.log('2. Setting up counter...');
    const setCmd = "SET counter 5";
    const setCmdPtr = module.allocateString(setCmd);
    const setResultPtr = module._redis_command(setCmdPtr);
    const setResult = setResultPtr ? module.UTF8ToString(setResultPtr) : null;
    console.log('SET result:', setResult);
    
    if (setResultPtr) module._free(setResultPtr);
    module.freeString(setCmdPtr);
    
    console.log('3. Testing INCR command...');
    const incrCmd = "INCR counter";
    const incrCmdPtr = module.allocateString(incrCmd);
    const incrResultPtr = module._redis_command(incrCmdPtr);
    const incrResult = incrResultPtr ? module.UTF8ToString(incrResultPtr) : null;
    console.log('INCR result:', incrResult);
    
    if (incrResultPtr) module._free(incrResultPtr);
    module.freeString(incrCmdPtr);
    
    console.log('4. Verifying with GET...');
    const getCmd = "GET counter";
    const getCmdPtr = module.allocateString(getCmd);
    const getResultPtr = module._redis_command(getCmdPtr);
    const getResult = getResultPtr ? module.UTF8ToString(getResultPtr) : null;
    console.log('GET result:', getResult);
    
    if (getResultPtr) module._free(getResultPtr);
    module.freeString(getCmdPtr);
    
    console.log('\nTest completed');
}

main().catch(console.error);