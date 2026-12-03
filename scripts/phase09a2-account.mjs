import {initializeApp}from'firebase-admin/app';import{getAuth}from'firebase-admin/auth';import{getFirestore}from'firebase-admin/firestore';
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:18080';process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:19099';const app=initializeApp({projectId:'demo-kenditasarla-rules'},'phase09a2-account');const auth=getAuth(app),db=getFirestore(app);
const uid='phase09a2-customer',email='phase09a2@example.test',password='Local09A2-test-only!';
try{await auth.getUser(uid)}catch{await auth.createUser({uid,email,password,emailVerified:true,displayName:'Phase09A2 Local Customer',phoneNumber:'+905550900902'});}
await db.doc(`users/${uid}`).set({full_name:'Phase09A2 Local Customer',email,phone:'+905550900902',phone_number:'+905550900902',phone_verified:true},{merge:true});
await db.doc('settings/storage/cloudinary/phase09a2-mock').set({cloud_name:'phase09a2-mock',api_key:'local-mock-only',api_secret:'local-mock-only',is_active:true});
console.log('Local Auth Emulator account and mock storage configuration ready; no cart writes.');process.exit(0);
