import express from 'express';
import session from 'express-session';
import passport from 'passport';
import jwt from 'jsonwebtoken';
import localAuth from './auth/local.js';
import morgan from 'morgan';
import * as db from './db/index.js';
import sqlite3 from 'sqlite3';
import setupGoogle from './auth/google.js';
import dotenv from 'dotenv';
 

const app = express();
dotenv.config();
localAuth.initPassport(passport);
app.use(morgan('dev'));


// EJS setup
app.set('view engine', 'ejs');


// Body parser for form data
app.use(express.urlencoded({ extended: true }));

// Session setup
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: true,
  cookie: { secure: false } // secure must be false if not https
}));


// Initialize Passport
app.use(passport.initialize());
app.use(passport.session());

// setup Google auth
setupGoogle(passport, db.db);
const dbInstance = db.db; // actual sqlite3.Database
console.log(db.db);
setupGoogle(passport, dbInstance); 


// Start server
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  next();
});


// Routes
app.get('/', (req, res) => {
  res.redirect('/login');
});


app.get('/signup', (req, res) => {
  res.render('signup');
});

app.post('/signup', localAuth.signup);


app.get('/verify', async (req, res) => {
    const { token } = req.query;
    if (!token) return res.send('Invalid verification link.');

    try {
        const decoded = jwt.verify(token, 'verify-secret');
        const email = decoded.email;

        // Update user as verified
        await new Promise((resolve, reject) => {
            const stmt = `UPDATE users SET verified = 1 WHERE email = ?`;
            db.db.run(stmt, [email], function(err) {
                if (err) reject(err);
                else resolve();
            });
        });

        res.send('Email verified! You can now <a href="/login">login</a>.');
    } catch (err) {
        console.error(err);
        res.send('Verification failed or link expired.');
    }
});


app.get('/login', (req, res) => {
  res.render('login');
});


app.post('/login', localAuth.login);



app.get('/profile', (req, res) => {
  // 1. Check for Passport user (used by Google Auth) OR your custom session user (used by local login)
  const authenticatedUser = req.user || req.session.user; 
  
  if (!authenticatedUser) {
    return res.redirect('/login');
  }

  console.log('User recognized:', authenticatedUser);
  res.render('profile', { user: authenticatedUser });
});



app.get('/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) {
      console.log(err);
    }
    res.redirect('/login');
  });
});

// Google OAuth routes
app.get("/auth/google", passport.authenticate("google", { scope: ["profile", "email"] }));

app.get("/auth/google/callback", 
  passport.authenticate("google", {
  successRedirect: "/profile",
  failureRedirect: "/login"
}));


export default app;