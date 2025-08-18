#!/usr/bin/env node

/**
 * Focused Sorted Set Commands Test
 * Tests the specific sorted set commands that were fixed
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

async function testSortedSets() {
    console.log('=== Redis WASM Sorted Set Test ===\n');
    
    const redis = new RedisWASM();
    
    try {
        // Initialize Redis WASM
        console.log('Initializing Redis WASM...');
        await redis.init({
            wasmPath: path.join(__dirname, '..', 'build', 'redis.js')
        });
        console.log('✓ Redis WASM initialized successfully\n');
        
        // Test sequence for sorted sets
        console.log('Testing Sorted Set Commands:');
        
        // Test ZADD - should work (already confirmed working)
        console.log('1. Testing ZADD...');
        try {
            const result1 = await redis.command('ZADD', 'myzset', '1', 'member1');
            const result2 = await redis.command('ZADD', 'myzset', '2', 'member2');
            const result3 = await redis.command('ZADD', 'myzset', '3', 'member3');
            console.log(`   ✓ ZADD: Added ${result1 + result2 + result3} members`);
        } catch (error) {
            console.log(`   ✗ ZADD: ${error.message}`);
            return;
        }
        
        // Test ZCARD - get cardinality 
        console.log('2. Testing ZCARD...');
        try {
            const result = await redis.command('ZCARD', 'myzset');
            console.log(`   ✓ ZCARD: ${result} members in set`);
        } catch (error) {
            console.log(`   ✗ ZCARD: ${error.message}`);
        }
        
        // Test ZSCORE - get score of member
        console.log('3. Testing ZSCORE...');
        try {
            const result = await redis.command('ZSCORE', 'myzset', 'member2');
            console.log(`   ✓ ZSCORE: member2 has score ${result}`);
        } catch (error) {
            console.log(`   ✗ ZSCORE: ${error.message}`);
        }
        
        // Test ZRANK - get rank of member
        console.log('4. Testing ZRANK...');
        try {
            const result = await redis.command('ZRANK', 'myzset', 'member2');
            console.log(`   ✓ ZRANK: member2 has rank ${result}`);
        } catch (error) {
            console.log(`   ✗ ZRANK: ${error.message}`);
        }
        
        // Test ZREVRANK - get reverse rank of member
        console.log('5. Testing ZREVRANK...');
        try {
            const result = await redis.command('ZREVRANK', 'myzset', 'member2');
            console.log(`   ✓ ZREVRANK: member2 has reverse rank ${result}`);
        } catch (error) {
            console.log(`   ✗ ZREVRANK: ${error.message}`);
        }
        
        // Test ZRANGE - get range of members
        console.log('6. Testing ZRANGE...');
        try {
            const result = await redis.command('ZRANGE', 'myzset', '0', '-1');
            console.log(`   ✓ ZRANGE: ${JSON.stringify(result)}`);
        } catch (error) {
            console.log(`   ✗ ZRANGE: ${error.message}`);
        }
        
        // Test ZRANGE with WITHSCORES
        console.log('7. Testing ZRANGE with WITHSCORES...');
        try {
            const result = await redis.command('ZRANGE', 'myzset', '0', '-1', 'WITHSCORES');
            console.log(`   ✓ ZRANGE WITHSCORES: ${JSON.stringify(result)}`);
        } catch (error) {
            console.log(`   ✗ ZRANGE WITHSCORES: ${error.message}`);
        }
        
        // Test ZREM - remove member
        console.log('8. Testing ZREM...');
        try {
            const result = await redis.command('ZREM', 'myzset', 'member1');
            console.log(`   ✓ ZREM: Removed ${result} member(s)`);
        } catch (error) {
            console.log(`   ✗ ZREM: ${error.message}`);
        }
        
        console.log('\n=== Test Summary ===');
        console.log('Sorted set implementation status:');
        console.log('- ZADD: Working ✓');
        console.log('- Other commands tested above');
        
    } catch (error) {
        console.error('Test failed:', error);
        process.exit(1);
    } finally {
        await redis.close();
    }
}

if (require.main === module) {
    testSortedSets().catch(console.error);
}

module.exports = { testSortedSets };