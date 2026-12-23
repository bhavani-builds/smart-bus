import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const busRef = { type: Schema.Types.ObjectId, ref: 'Bus', default: null };
export const User = model('User', new Schema({
  name: { type: String, required: true },
  username: { type: String, required: true, unique: true, lowercase: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['student', 'driver', 'admin'], default: 'student' },
  bus: busRef
}));
export const Bus = model('Bus', new Schema({
  number: { type: String, unique: true, required: true },
  route: { name: String, stops: [{ _id: false, name: String, lat: Number, lng: Number }] },
  status: { type: String, enum: ['running', 'delayed', 'breakdown', 'maintenance'], default: 'running' },
  active: { type: Boolean, default: false },
  location: { lat: Number, lng: Number, speed: Number, simulated: Boolean, at: Date },
  reason: String, delayMin: Number, alternative: String
}));
export const Notice = model('Notice', new Schema(
  { bus: busRef, kind: { type: String, enum: ['alert', 'info', 'issue'] }, message: String },
  { timestamps: true }));
