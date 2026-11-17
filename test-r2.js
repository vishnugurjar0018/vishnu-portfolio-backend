
import r2 from "./config/r2.js";
import { HeadBucketCommand } from "@aws-sdk/client-s3";
import dotenv from "dotenv";

dotenv.config();

const testR2Connection = async () => {
  try {
    await r2.send(
      new HeadBucketCommand({
        Bucket: process.env.R2_BUCKET_NAME,
      })
    );

    console.log("R2 Connected Successfully!");
    console.log("Bucket:", process.env.R2_BUCKET_NAME);
  } catch (error) {
    console.error("R2 Connection Failed!");
    console.error("Error:", error.name);
    console.error("Message:", error.message);
  }
};

testR2Connection();
