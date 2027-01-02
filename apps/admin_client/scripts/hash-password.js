import bcrypt from 'bcrypt';

// Replace '123' with the admin password you want, and do not commit it.
const password = '123';

console.log('BCrypt Hash:', await bcrypt.hash(password, 10));
console.log('\nCopy this hash into your .env.local file as ADMIN_PASSWORD_HASH');
