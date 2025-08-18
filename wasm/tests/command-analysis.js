#!/usr/bin/env node

/**
 * Redis WASM Command Analysis Tool
 * Analyzes current command support and plans expansion phases
 */

const path = require('path');

// Import the Redis WASM wrapper
let RedisWASM;
try {
    RedisWASM = require('../js/redis-wrapper.js');
} catch (error) {
    console.error('Failed to load RedisWASM:', error.message);
    process.exit(1);
}

// Test command groups with representative commands
const COMMAND_GROUPS = {
    // Already working
    'basic_string': ['SET', 'GET', 'DEL'],
    
    // Phase 1: Hash commands
    'hash': ['HSET', 'HGET', 'HDEL', 'HGETALL', 'HKEYS', 'HVALS', 'HEXISTS', 'HLEN'],
    
    // Phase 2: List commands  
    'list': ['LPUSH', 'RPUSH', 'LPOP', 'RPOP', 'LLEN', 'LINDEX', 'LRANGE', 'LSET'],
    
    // Phase 3: Set commands
    'set': ['SADD', 'SREM', 'SMEMBERS', 'SISMEMBER', 'SCARD', 'SUNION', 'SINTER'],
    
    // Phase 4: Sorted Set commands
    'sorted_set': ['ZADD', 'ZREM', 'ZRANGE', 'ZSCORE', 'ZCARD', 'ZRANK', 'ZREVRANK'],
    
    // Phase 5: Advanced String commands
    'advanced_string': ['INCR', 'DECR', 'INCRBY', 'DECRBY', 'APPEND', 'STRLEN', 'SUBSTR'],
    
    // Phase 6: Expiration commands
    'expiration': ['EXPIRE', 'EXPIREAT', 'TTL', 'PERSIST', 'PEXPIRE', 'PTTL'],
    
    // Phase 7: Key management
    'key_mgmt': ['EXISTS', 'TYPE', 'KEYS', 'RENAME', 'RENAMENX', 'RANDOMKEY', 'DBSIZE'],
    
    // Database commands
    'database': ['FLUSHDB', 'FLUSHALL', 'SELECT'],
    
    // Info commands
    'info': ['INFO', 'PING', 'ECHO', 'TIME']
};

async function main() {
    console.log('=== Redis WASM Command Analysis ===\n');
    
    const redis = new RedisWASM();
    
    try {
        // Initialize Redis WASM
        console.log('Initializing Redis WASM...');
        await redis.init({
            wasmPath: path.join(__dirname, '..', 'build', 'redis.js')
        });
        console.log('✓ Redis WASM initialized successfully\n');
        
        // Test each command group
        const results = {};
        
        for (const [groupName, commands] of Object.entries(COMMAND_GROUPS)) {
            console.log(`Testing ${groupName} commands:`);
            results[groupName] = {
                working: [],
                failing: [],
                errors: []
            };
            
            for (const cmd of commands) {
                try {
                    let testResult;
                    
                    // Use appropriate test data for each command type
                    switch (cmd) {
                        case 'SET':
                            testResult = await redis.command('SET', 'test_key', 'test_value');
                            break;
                        case 'GET':
                            await redis.command('SET', 'test_key', 'test_value');
                            testResult = await redis.command('GET', 'test_key');
                            break;
                        case 'DEL':
                            await redis.command('SET', 'test_key', 'test_value');
                            testResult = await redis.command('DEL', 'test_key');
                            break;
                        case 'HSET':
                            testResult = await redis.command('HSET', 'test_hash', 'field1', 'value1');
                            break;
                        case 'HGET':
                            await redis.command('HSET', 'test_hash', 'field1', 'value1');
                            testResult = await redis.command('HGET', 'test_hash', 'field1');
                            break;
                        case 'HDEL':
                            await redis.command('HSET', 'test_hash', 'field1', 'value1');
                            testResult = await redis.command('HDEL', 'test_hash', 'field1');
                            break;
                        case 'HGETALL':
                            await redis.command('HSET', 'test_hash', 'field1', 'value1');
                            await redis.command('HSET', 'test_hash', 'field2', 'value2');
                            testResult = await redis.command('HGETALL', 'test_hash');
                            break;
                        case 'HKEYS':
                            await redis.command('HSET', 'test_hash', 'field1', 'value1');
                            await redis.command('HSET', 'test_hash', 'field2', 'value2');
                            testResult = await redis.command('HKEYS', 'test_hash');
                            break;
                        case 'HVALS':
                            await redis.command('HSET', 'test_hash', 'field1', 'value1');
                            await redis.command('HSET', 'test_hash', 'field2', 'value2');
                            testResult = await redis.command('HVALS', 'test_hash');
                            break;
                        case 'HEXISTS':
                            await redis.command('HSET', 'test_hash', 'field1', 'value1');
                            testResult = await redis.command('HEXISTS', 'test_hash', 'field1');
                            break;
                        case 'HLEN':
                            await redis.command('HSET', 'test_hash', 'field1', 'value1');
                            testResult = await redis.command('HLEN', 'test_hash');
                            break;
                        case 'LPUSH':
                            testResult = await redis.command('LPUSH', 'test_list', 'item1');
                            break;
                        case 'RPUSH':
                            testResult = await redis.command('RPUSH', 'test_list', 'item2');
                            break;
                        case 'LPOP':
                            await redis.command('LPUSH', 'test_list', 'item1');
                            testResult = await redis.command('LPOP', 'test_list');
                            break;
                        case 'RPOP':
                            await redis.command('RPUSH', 'test_list', 'item1');
                            testResult = await redis.command('RPOP', 'test_list');
                            break;
                        case 'LLEN':
                            await redis.command('LPUSH', 'test_list', 'item1');
                            testResult = await redis.command('LLEN', 'test_list');
                            break;
                        case 'LINDEX':
                            await redis.command('LPUSH', 'test_list', 'item1');
                            testResult = await redis.command('LINDEX', 'test_list', '0');
                            break;
                        case 'LRANGE':
                            await redis.command('LPUSH', 'test_list', 'item1');
                            await redis.command('LPUSH', 'test_list', 'item2');
                            testResult = await redis.command('LRANGE', 'test_list', '0', '-1');
                            break;
                        case 'LSET':
                            await redis.command('LPUSH', 'test_list', 'item1');
                            testResult = await redis.command('LSET', 'test_list', '0', 'newitem');
                            break;
                        case 'SADD':
                            testResult = await redis.command('SADD', 'test_set', 'member1');
                            break;
                        case 'SREM':
                            await redis.command('SADD', 'test_set', 'member1');
                            testResult = await redis.command('SREM', 'test_set', 'member1');
                            break;
                        case 'SMEMBERS':
                            await redis.command('SADD', 'test_set', 'member1');
                            await redis.command('SADD', 'test_set', 'member2');
                            testResult = await redis.command('SMEMBERS', 'test_set');
                            break;
                        case 'SISMEMBER':
                            await redis.command('SADD', 'test_set', 'member1');
                            testResult = await redis.command('SISMEMBER', 'test_set', 'member1');
                            break;
                        case 'SCARD':
                            await redis.command('SADD', 'test_set', 'member1');
                            testResult = await redis.command('SCARD', 'test_set');
                            break;
                        case 'SINTER':
                            await redis.command('SADD', 'test_set1', 'member1');
                            await redis.command('SADD', 'test_set2', 'member1');
                            testResult = await redis.command('SINTER', 'test_set1', 'test_set2');
                            break;
                        case 'ZADD':
                            testResult = await redis.command('ZADD', 'test_zset', '1', 'member1');
                            break;
                        case 'INCR':
                            await redis.command('SET', 'counter', '5');
                            testResult = await redis.command('INCR', 'counter');
                            break;
                        case 'EXPIRE':
                            await redis.command('SET', 'temp_key', 'temp_value');
                            testResult = await redis.command('EXPIRE', 'temp_key', '60');
                            break;
                        case 'EXISTS':
                            await redis.command('SET', 'test_key', 'test_value');
                            testResult = await redis.command('EXISTS', 'test_key');
                            break;
                        case 'TYPE':
                            await redis.command('SET', 'test_key', 'test_value');
                            testResult = await redis.command('TYPE', 'test_key');
                            break;
                        case 'FLUSHDB':
                            testResult = await redis.command('FLUSHDB');
                            break;
                        case 'PING':
                            testResult = await redis.command('PING');
                            break;
                        case 'INFO':
                            testResult = await redis.command('INFO');
                            break;
                        default:
                            // Generic test for unknown commands
                            testResult = await redis.command(cmd);
                    }
                    
                    console.log(`  ✓ ${cmd}: ${JSON.stringify(testResult).substring(0, 50)}${JSON.stringify(testResult).length > 50 ? '...' : ''}`);
                    results[groupName].working.push(cmd);
                    
                } catch (error) {
                    if (error.message.includes('unknown command')) {
                        console.log(`  ✗ ${cmd}: Command not implemented`);
                        results[groupName].failing.push(cmd);
                    } else {
                        console.log(`  ! ${cmd}: Error - ${error.message}`);
                        results[groupName].errors.push({cmd, error: error.message});
                    }
                }
            }
            console.log('');
        }
        
        // Generate analysis report
        console.log('=== ANALYSIS SUMMARY ===\n');
        
        let totalWorking = 0, totalFailing = 0, totalErrors = 0;
        
        for (const [groupName, data] of Object.entries(results)) {
            const workingCount = data.working.length;
            const failingCount = data.failing.length;
            const errorCount = data.errors.length;
            const totalCount = workingCount + failingCount + errorCount;
            
            totalWorking += workingCount;
            totalFailing += failingCount;
            totalErrors += errorCount;
            
            console.log(`${groupName.toUpperCase()}:`);
            console.log(`  Working: ${workingCount}/${totalCount} (${Math.round(workingCount/totalCount*100)}%)`);
            
            if (failingCount > 0) {
                console.log(`  Missing: ${data.failing.join(', ')}`);
            }
            if (errorCount > 0) {
                console.log(`  Errors: ${data.errors.map(e => e.cmd).join(', ')}`);
            }
            console.log('');
        }
        
        const grandTotal = totalWorking + totalFailing + totalErrors;
        console.log(`OVERALL: ${totalWorking}/${grandTotal} commands working (${Math.round(totalWorking/grandTotal*100)}%)\n`);
        
        // Generate implementation plan
        console.log('=== IMPLEMENTATION PRIORITY ===\n');
        
        const phases = [
            {name: 'Phase 1: Hash Commands', group: 'hash', priority: 'HIGH'},
            {name: 'Phase 2: List Commands', group: 'list', priority: 'HIGH'},
            {name: 'Phase 3: Set Commands', group: 'set', priority: 'MEDIUM'},
            {name: 'Phase 4: Sorted Set Commands', group: 'sorted_set', priority: 'MEDIUM'},
            {name: 'Phase 5: Advanced String Commands', group: 'advanced_string', priority: 'LOW'},
            {name: 'Phase 6: Expiration Commands', group: 'expiration', priority: 'MEDIUM'},
            {name: 'Phase 7: Key Management', group: 'key_mgmt', priority: 'HIGH'}
        ];
        
        for (const phase of phases) {
            const groupData = results[phase.group];
            const missing = groupData ? groupData.failing : [];
            if (missing.length > 0) {
                console.log(`${phase.name} [${phase.priority}]:`);
                console.log(`  Commands to implement: ${missing.join(', ')}`);
                console.log(`  Estimated effort: ${missing.length} commands\n`);
            }
        }
        
    } catch (error) {
        console.error('Test failed:', error);
        process.exit(1);
    } finally {
        await redis.close();
    }
}

if (require.main === module) {
    main().catch(console.error);
}

module.exports = { COMMAND_GROUPS };