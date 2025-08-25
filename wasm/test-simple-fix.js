#!/usr/bin/env node

const path = require('path');
const RedisWASM = require('./js/redis-wrapper.js');

async function testSimpleFix() {
    const redis = new RedisWASM();
    await redis.init({
        wasmPath: path.join(__dirname, 'build', 'redis.js'),
        enablePersistence: false
    });

    console.log('Testing simple data structure operations after fix:\n');

    const tests = [
        ['SET', 'test', 'value'],
        ['GET', 'test'],
        ['INCR', 'counter'],
        ['INCR', 'counter'],
        ['SET', 'counter2', '10'],
        ['INCR', 'counter2'],
        ['HSET', 'hash1', 'field1', 'value1'],
        ['HGET', 'hash1', 'field1'],
        ['LPUSH', 'list1', 'item1'],
        ['LLEN', 'list1'],
        ['SADD', 'set1', 'member1'],
        ['SCARD', 'set1']
    ];

    for (const test of tests) {
        try {
            const result = await redis.command(...test);
            console.log(`✅ ${test.join(' ')} -> ${JSON.stringify(result)}`);
        } catch (error) {
            console.log(`❌ ${test.join(' ')} -> ERROR: ${error.message}`);
        }
    }

    await redis.close();
}

testSimpleFix().catch(console.error);