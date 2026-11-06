declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    GIU_ENVIRONMENT?: string;
    BUCKET?: R2Bucket;
  }
}
