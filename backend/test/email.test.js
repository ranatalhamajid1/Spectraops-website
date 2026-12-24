const assert = require('node:assert/strict');
const { test } = require('node:test');
const { buildMessage } = require('../services/emailService');

test('what a visitor typed can’t add HTML or headers to our email', () => {
    const message = buildMessage({ subject: 'Hi\r\nBcc: all@example.com', replyTo: 'a@example.com', rows: [['Name', '<img src=x onerror=alert(1)>'], ['Company', null], ['Message', 'one\ntwo']] });
    assert.equal(message.subject, 'Hi Bcc: all@example.com');
    assert.match(message.html, /&lt;img src=x/);
    assert.doesNotMatch(message.html, /<img|Company/);
    assert.match(message.html, /one<br>two/);
});
