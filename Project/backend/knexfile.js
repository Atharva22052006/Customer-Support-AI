require('dotenv').config();

module.exports = {
  development: {
    client: 'mysql2',
    connection: {
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      // local dev only, loopback host: avoids needing TLS for caching_sha2_password's RSA key exchange
      allowPublicKeyRetrieval: true,
    },
    migrations: { directory: './migrations' },
    seeds: { directory: './seeds' },
  },
  test: {
    client: 'mysql2',
    connection: {
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME_TEST || 'store_test',
    },
    migrations: { directory: './migrations' },
    seeds: { directory: './seeds' },
  },
};
