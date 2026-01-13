import jwt from "jsonwebtoken";
import db from "../init/mysqlConnection.js";

const secret_key = process.env.JWT_SECRET;

export default async function isAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "No token provided" });
    }

    const token = authHeader.split(" ")[1];

    const payload = jwt.verify(token, secret_key);

    if (!payload?.id) {
      return res.status(401).json({ message: "Invalid token" });
    }

    const [user] = await db.query(
      "SELECT id, name, email, role FROM register WHERE id = ?",
      [payload.id]
    );

    if (user.length === 0) {
      return res.status(401).json({ message: "User not found" });
    }

    req.user = user[0];

    next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}
