import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User, Bus, Notice } from './models.js';
const { MONGO_URI, SEED_PASSWORD } = process.env;
if (!SEED_PASSWORD || SEED_PASSWORD.length < 8) throw new Error('Set SEED_PASSWORD (8+ characters) in .env');
await mongoose.connect(MONGO_URI);
await Promise.all([User.deleteMany(), Bus.deleteMany(), Notice.deleteMany()]);
const stops = list => list.map(([name, lat, lng]) => ({ name, lat, lng }));
const [a, b] = await Bus.create([
  { number: 'BUS-01', route: { name: 'City to Campus', stops: stops([['Central Station', 17.433, 78.501], ['Market Square', 17.44, 78.49], ['Lake View', 17.447, 78.475], ['College Gate', 17.455, 78.46]]) } },
  { number: 'BUS-02', route: { name: 'North to Campus', stops: stops([['North Colony', 17.49, 78.47], ['Cross Roads', 17.475, 78.465], ['College Gate', 17.455, 78.46]]) } }
]);
const password = await bcrypt.hash(SEED_PASSWORD, 12);
const add = (username, role, bus) => ({ name: username, username, email: `${username}@example.com`, role, bus, password });
await User.create([add('admin', 'admin'), add('driver1', 'driver', a._id), add('driver2', 'driver', b._id), add('student1', 'student', a._id)]);
console.log('Seeded: admin, driver1, driver2, student1');
await mongoose.disconnect();
