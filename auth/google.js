import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import dotenv from "dotenv";
dotenv.config();

function setupGoogle(passport, db) {
  // helper to wrap db.run in Promise
  const runAsync = (sql, params = []) =>
    new Promise((resolve, reject) => {
      db.run(sql, params, function (err) {
        if (err) reject(err);
        else resolve(this.lastID);
      });
    });

  const getAsync = (sql, params = []) =>
    new Promise((resolve, reject) => {
      db.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });

  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: process.env.GOOGLE_CALLBACK_URL,
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          console.log("Google profile:", profile); // debug

          const email = profile.emails?.[0]?.value;
          const photo = profile.photos?.[0]?.value;
          const verified = profile.emails?.[0]?.verified ? 1 : 0;
          const provider = "google";

         let user = await getAsync("SELECT * FROM users WHERE google_id = ?", [
            profile.id,
          ]);

          // NEW STEP: If user not found by google_id, check if they exist by email (from manual signup)
          if (!user) {
              user = await getAsync("SELECT * FROM users WHERE email = ?", [email]);
          }
          
          if (!user) {
            // User is truly new: Perform the INSERT
            const lastID = await runAsync(
              "INSERT INTO users (google_id, email, name, photo, provider, verified) VALUES (?,?,?,?,?,?)",
              [
                profile.id,
                email,
                profile.displayName,
                photo,
                provider,
                verified,
              ]
            );
            user = await getAsync("SELECT * FROM users WHERE id = ?", [lastID]);
          } else {
            // User found by google_id OR by email: Update and link the account

            // NEW: If user was found by email but doesn't have a google_id, link it now.
            if (!user.google_id) {
                await runAsync("UPDATE users SET google_id = ?, verified = ?, provider = ? WHERE id = ?", [
                    profile.id,
                    verified,
                    provider,
                    user.id,
                ]);
            } else {
                // Regular update if account was already linked
                await runAsync("UPDATE users SET verified = ?, provider = ? WHERE id = ?", [
                    verified,
                    provider,
                    user.id,
                ]);
            }
            user.verified = verified; // ensure the returned user object is up-to-date
          }

          done(null, user);
        } catch (err) {
          done(err);
        }
      }
    )
  );

  passport.serializeUser((user, done) => done(null, user.id));
  passport.deserializeUser(async (id, done) => {
    try {
      const user = await getAsync("SELECT * FROM users WHERE id = ?", [id]);
      done(null, user);
    } catch (err) {
      done(err);
    }
  });
}

export default setupGoogle;
