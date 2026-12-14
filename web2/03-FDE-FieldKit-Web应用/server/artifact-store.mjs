// 产物存储抽象层：解耦 Agent 任务与具体存储后端。
// 默认 LocalArtifactStore（写 .data/agent-jobs/<jobId>/），无需新依赖。
// 预留 S3ArtifactStore 骨架：配置齐全时启用，动态 import @aws-sdk/client-s3（未安装给明确提示）。
import fs from 'node:fs';
import path from 'node:path';

function safeName(name) {
  if (typeof name !== 'string' || !name.trim()) throw Object.assign(new Error('非法文件名'), { status: 400 });
  const base = path.basename(name);
  if (base !== name || base === '.' || base === '..' || name.includes('/') || name.includes('\\')) {
    throw Object.assign(new Error('文件名不允许包含路径'), { status: 400 });
  }
  return base;
}

// 统一接口：put / get / exists / list / delete
export class LocalArtifactStore {
  constructor(rootDir) {
    this.rootDir = rootDir;
  }
  _jobDir(jobId) { return path.join(this.rootDir, jobId); }
  _file(jobId, name) { return path.join(this._jobDir(jobId), safeName(name)); }

  async put(jobId, name, data) {
    const dir = this._jobDir(jobId);
    fs.mkdirSync(dir, { recursive: true });
    const file = this._file(jobId, name);
    fs.writeFileSync(file, typeof data === 'string' ? Buffer.from(data) : data);
    const stat = fs.statSync(file);
    return { name: safeName(name), path: path.relative(this.rootDir, file), size: stat.size, updatedAt: stat.mtime.toISOString() };
  }
  async get(jobId, name) {
    const file = this._file(jobId, name);
    return fs.existsSync(file) ? fs.readFileSync(file) : null;
  }
  async exists(jobId, name) { return fs.existsSync(this._file(jobId, name)); }
  async list(jobId) {
    const dir = this._jobDir(jobId);
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter(e => e.isFile())
      .map(e => {
        const stat = fs.statSync(path.join(dir, e.name));
        return { name: e.name, size: stat.size, updatedAt: stat.mtime.toISOString() };
      });
  }
  async delete(jobId, name) {
    const file = this._file(jobId, name);
    if (!fs.existsSync(file)) return false;
    fs.unlinkSync(file);
    return true;
  }
  // 仅供本地下载流使用
  resolve(jobId, name) { return this._file(jobId, name); }
}

// S3 兼容存储骨架。当前不强制启用；配置齐全时才加载 SDK，避免无谓依赖。
export class S3ArtifactStore {
  constructor({ endpoint, bucket, region, accessKeyId, secretAccessKey, prefix = '' }) {
    if (!bucket) throw new Error('S3ArtifactStore 缺少 bucket 配置');
    this.bucket = bucket;
    this.prefix = prefix.replace(/\/$/, '');
    this.client = null;
    this.config = { endpoint, region, accessKeyId, secretAccessKey };
  }
  async _client() {
    if (this.client) return this.client;
    let S3Client;
    try {
      ({ S3Client } = await import('@aws-sdk/client-s3'));
    } catch {
      throw new Error('未安装 @aws-sdk/client-s3，请先 npm install 或改用 LocalArtifactStore');
    }
    this.client = new S3Client({
      ...(this.config.endpoint ? { endpoint: this.config.endpoint, forcePathStyle: true } : {}),
      region: this.config.region || 'us-east-1',
      credentials: { accessKeyId: this.config.accessKeyId, secretAccessKey: this.config.secretAccessKey },
    });
    return this.client;
  }
  _key(jobId, name) { return `${this.prefix ? this.prefix + '/' : ''}${jobId}/${safeName(name)}`; }
  async put(jobId, name, data) {
    const { PutObjectCommand } = await import('@aws-sdk/client-s3');
    const client = await this._client();
    const body = typeof data === 'string' ? Buffer.from(data) : data;
    await client.send(new PutObjectCommand({ Bucket: this.bucket, Key: this._key(jobId, name), Body: body }));
    return { name: safeName(name), path: `s3://${this.bucket}/${this._key(jobId, name)}`, size: body.length, updatedAt: new Date().toISOString() };
  }
  async get(jobId, name) {
    const { GetObjectCommand } = await import('@aws-sdk/client-s3');
    const client = await this._client();
    const res = await client.send(new GetObjectCommand({ Bucket: this.bucket, Key: this._key(jobId, name) }));
    return Buffer.from(await res.Body.transformToByteArray());
  }
  async exists(jobId, name) {
    const { HeadObjectCommand } = await import('@aws-sdk/client-s3');
    const client = await this._client();
    try { await client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: this._key(jobId, name) })); return true; }
    catch { return false; }
  }
  async list(jobId) {
    const { ListObjectsV2Command } = await import('@aws-sdk/client-s3');
    const client = await this._client();
    const prefix = `${this.prefix ? this.prefix + '/' : ''}${jobId}/`;
    const res = await client.send(new ListObjectsV2Command({ Bucket: this.bucket, Prefix: prefix }));
    return (res.Contents || []).map(o => ({ name: path.basename(o.Key), size: o.Size, updatedAt: o.LastModified?.toISOString() }));
  }
  async delete(jobId, name) {
    const { DeleteObjectCommand } = await import('@aws-sdk/client-s3');
    const client = await this._client();
    await client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: this._key(jobId, name) }));
    return true;
  }
}

// 按环境选择存储后端；默认 Local。
export function createArtifactStore(jobsDir) {
  const kind = (process.env.AGENT_ARTIFACT_STORE || 'local').toLowerCase();
  if (kind === 's3') {
    return new S3ArtifactStore({
      endpoint: process.env.AGENT_S3_ENDPOINT,
      bucket: process.env.AGENT_S3_BUCKET,
      region: process.env.AGENT_S3_REGION,
      accessKeyId: process.env.AGENT_S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.AGENT_S3_SECRET_ACCESS_KEY,
      prefix: process.env.AGENT_S3_PREFIX || '',
    });
  }
  return new LocalArtifactStore(jobsDir);
}
