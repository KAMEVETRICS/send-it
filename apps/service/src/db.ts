import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import type { Binding,ReceiptV1,TipIntent } from '../../../packages/core/src/types';
export interface StoredIntent extends TipIntent {
  senderUserId?:string;recipientUserId?:string;createdAt:number;signingAt?:number;lastChecked?:number;
  senderFingerprint:string;recipientFingerprint:string;lastError?:string;
  recipientLabel?:string;
}
export class Database {
  readonly sql:DatabaseSync;
  constructor(path:string) {this.sql=new DatabaseSync(path);this.sql.exec(readFileSync(new URL('../../../migrations/001_initial.sql',import.meta.url),'utf8'));}
  close(){this.sql.close();}
  transaction<T>(operation:()=>T):T {this.sql.exec('BEGIN IMMEDIATE');try{const result=operation();this.sql.exec('COMMIT');return result;}catch(error){this.sql.exec('ROLLBACK');throw error;}}
  get<T>(kind:string,id:string):T|undefined {const row=this.sql.prepare('SELECT data FROM records WHERE kind=? AND id=?').get(kind,id) as {data:string}|undefined;return row?JSON.parse(row.data):undefined;}
  put(kind:string,id:string,data:unknown){this.sql.prepare('INSERT INTO records VALUES (?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').run(kind,id,JSON.stringify(data));}
  delete(kind:string,id:string){this.sql.prepare('DELETE FROM records WHERE kind=? AND id=?').run(kind,id);}
  records<T>(kind:string):{id:string;data:T}[]{return (this.sql.prepare('SELECT id,data FROM records WHERE kind=?').all(kind) as {id:string;data:string}[]).map(r=>({id:r.id,data:JSON.parse(r.data)}));}
  binding(user:string):Binding|undefined {const row=this.sql.prepare('SELECT data FROM bindings WHERE user_id=?').get(user) as {data:string}|undefined;return row?JSON.parse(row.data):undefined;}
  addressOwner(address:string):string|undefined{return (this.sql.prepare('SELECT user_id FROM bindings WHERE address=?').get(address) as {user_id:string}|undefined)?.user_id;}
  saveBinding(b:Binding){this.sql.prepare('INSERT INTO bindings VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET address=excluded.address,data=excluded.data').run(b.telegramUserId,b.address,JSON.stringify(b));}
  intent(id:string):StoredIntent|undefined{const row=this.sql.prepare('SELECT data FROM intents WHERE id=?').get(id) as {data:string}|undefined;return row?JSON.parse(row.data):undefined;}
  intents():StoredIntent[]{return (this.sql.prepare('SELECT data FROM intents').all() as {data:string}[]).map(r=>JSON.parse(r.data));}
  updateIntent(i:StoredIntent){this.sql.prepare('INSERT INTO intents VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET tx_hash=excluded.tx_hash,data=excluded.data').run(i.id,i.sourceUpdateId,i.txHash??null,JSON.stringify(i));}
  byUpdate(update:string):StoredIntent|undefined{const row=this.sql.prepare('SELECT data FROM intents WHERE source_update_id=?').get(update) as {data:string}|undefined;return row?JSON.parse(row.data):undefined;}
  receipt(id:string):ReceiptV1|undefined{const row=this.sql.prepare('SELECT data FROM accepted_receipts WHERE intent_id=?').get(id) as {data:string}|undefined;return row?JSON.parse(row.data):undefined;}
  accept(id:string,receipt:ReceiptV1){this.sql.prepare('INSERT OR IGNORE INTO accepted_receipts VALUES (?,?,?)').run(id,receipt.txHash,JSON.stringify(receipt));}
  enqueue(id:string,user:string,payload:unknown,now:number){this.sql.prepare('INSERT OR IGNORE INTO outbox(id,user_id,payload,available_at) VALUES (?,?,?,?)').run(id,user,JSON.stringify(payload),now);}
}
