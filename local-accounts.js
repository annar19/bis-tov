function createLocalAccounts() {
  const prefix = 'bis-tov-local-account-v1:';
  const encode = bytes => {
    let data = '';
    for (let offset=0; offset<bytes.length; offset+=8192) {
      data += String.fromCharCode(...bytes.subarray(offset,offset+8192));
    }
    return btoa(data);
  };
  const decode = value => Uint8Array.from(atob(value),character=>character.charCodeAt(0));
  const storageKey = username => prefix+username.normalize('NFKC').trim().toLowerCase();
  let active;

  async function derive(password,salt) {
    if (!globalThis.crypto?.subtle) throw Error('crypto');
    const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,
      {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }

  async function seal(journal,key,salt,name) {
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const additionalData=new TextEncoder().encode(name);
    const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},key,new TextEncoder().encode(JSON.stringify(journal)));
    return JSON.stringify({salt:encode(salt),iv:encode(iv),ciphertext:encode(new Uint8Array(ciphertext))});
  }

  return {
    async signUp(username,password,journal) {
      const name=storageKey(username);
      if (name===prefix) throw Error('username');
      if (localStorage.getItem(name)!==null) throw Error('duplicate');
      if (!globalThis.crypto?.subtle) throw Error('crypto');
      const salt=crypto.getRandomValues(new Uint8Array(16));
      const key=await derive(password,salt);
      const raw=await seal(journal,key,salt,name);
      if (localStorage.getItem(name)!==null) throw Error('duplicate');
      localStorage.setItem(name,raw);
      active={name,salt,key,raw};
      return journal;
    },
    async signIn(username,password) {
      const name=storageKey(username);
      const raw=localStorage.getItem(name);
      if (!raw) throw Error('credentials');
      const record=JSON.parse(raw);
      const salt=decode(record.salt);
      const key=await derive(password,salt);
      const additionalData=new TextEncoder().encode(name);
      const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(record.iv),additionalData},key,decode(record.ciphertext));
      const journal=JSON.parse(new TextDecoder().decode(data));
      active={name,salt,key,raw};
      return journal;
    },
    async save(journal) {
      const {name,salt,key,raw}=active;
      const encrypted=await seal(journal,key,salt,name);
      if (localStorage.getItem(name)!==raw) return false;
      localStorage.setItem(name,encrypted);
      active.raw=encrypted;
      return true;
    },
    signOut() { active=undefined; }
  };
}
