import { Strategy as LocalStrategy } from "passport-local";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import * as db from "../db/index.js";
import Errors, { HttpCode, Message } from '../libs/error.js';  // Going up one level to the root


const localAuth = {
  initPassport: function (passport) {
    passport.use(
      new LocalStrategy(
        { usernameField: "email" },
        async (email, password, done) => {
          try {
            const user = await db.findUserByEmail(email);
            if (!user) return done(null, false, { message: "User not found" });

            const match = await bcrypt.compare(password, user.passwordHash);
            if (!match)
              return done(null, false, { message: "Incorrect password" });

            const token = jwt.sign({ email: user.email }, "test-secret", {
              expiresIn: "1h",
            });
            user.token = token;

            return done(null, user);
          } catch (err) {
            return done(err);
          }
        }
      )
    );

    passport.serializeUser((user, done) => done(null, user.email));
    passport.deserializeUser(async (email, done) => {
      const user = await db.findUserByEmail(email);
      done(null, user);
    });
  },

  signup: async function (req, res) {
    const { email, name, password } = req.body;

    try {
      // Hash password for your app (never send to Google)
      const passwordHash = await bcrypt.hash(password, 10);

      // Insert user into DB with verified = 0
      await new Promise((resolve, reject) => {
        const stmt = `INSERT INTO users (email, passwordHash, name, provider, verified) VALUES (?, ?, ?, 'local', 0)`;
        db.db.run(stmt, [email, passwordHash, name], function (err) {
          if (err) reject(err);
          else resolve();
        });
      });

      // Generate Google OAuth URL
      const state = Math.random().toString(36).substring(2, 15); // simple random string, you can save in DB for CSRF
      const params = new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID,
        redirect_uri: process.env.GOOGLE_CALLBACK_URL,
        response_type: "code",
        scope: "openid email profile",
        state,
        login_hint: email,
        prompt: "select_account",
      });

      // Redirect user to Google login page
      res.redirect(
        "https://accounts.google.com/o/oauth2/v2/auth?" + params.toString()
      );
    } catch (err) {
      if (err.code === 'SQLITE_CONSTRAINT') {
       console.error(new Errors(HttpCode.BAD_REQUEST, Message.USED_NICK_PHONE));
        
        return res.render("signup", {
          error: new Errors(HttpCode.BAD_REQUEST, Message.USED_NICK_PHONE).message,
        });
      }
      console.error(err);
      res.redirect("/signup");
    }
  },

  login: async function (req, res) {
    const { email, password } = req.body;
    try {
      const dbUser = await db.findUserByEmail(email);
      if (!dbUser) return res.redirect("/login");

      // Prevent login if not verified
      if (dbUser.verified === 0)
        return res.send("Please verify your email before logging in.");

      const match = await bcrypt.compare(password, dbUser.passwordHash);
      if (!match) return res.redirect("/login");

      const token = jwt.sign({ email: dbUser.email }, "test-secret", {
        expiresIn: "1h",
      });
      req.session.user = {
        name: dbUser.name,
        email: dbUser.email,
        provider: "local",
        token,
      };
      res.redirect("/profile");
    } catch (err) {
      console.error(err);
      res.redirect("/login?error=server_error"); 
    }
  },

  googleCallback: async function (req, res) {
    const { code } = req.query;

    try {
      // Step 1: Get user info from Google
      const { email, name } = await getGoogleUserInfo(code);
      console.log("Google returned email:", email);

      // Step 2: Check if the user exists in the DB before insertion
      const existingUser = await findUserByEmail(email);

      // Debug: Check if user exists
      if (existingUser) {
        console.log("Existing user found:", existingUser);
        // If user exists, verify them
        await updateUserVerified(existingUser.id);
      } else {
        // If user doesn't exist, insert the new user
        console.log("Inserting new user:", email);
        await insertNewUser(email, name, "google");
      }

      // Step 3: Create session/JWT and set user session
      req.session.user = email;
      console.log("Session created for:", email);

      // Step 4: Redirect to profile page
      res.redirect("/profile");
    } catch (err) {
      console.error("Error during Google callback:", err);
      res.status(500).send("Something went wrong during authentication.");
    }
  },
};

export default localAuth;
