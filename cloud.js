function createCloudClient(config) {
  if (!config) return null;
  const base = new URL(config.url);
  if (base.protocol !== 'https:' || base.username || base.password) {
    throw new Error('A secure Supabase project URL is required');
  }
  let session;
  let revision;
  const endpoint = '/rest/v1/journal_snapshots';

  async function request(path, {method='GET', body, prefer}={}) {
    const headers = {apikey:config.publishableKey, 'Content-Type':'application/json'};
    if (session) headers.Authorization = 'Bearer '+session.access_token;
    if (prefer) headers.Prefer = prefer;
    const response = await fetch(new URL(path,base),{
      method, headers, body:body===undefined?undefined:JSON.stringify(body),
      cache:'no-store', credentials:'omit', redirect:'error'
    });
    if (!response.ok) {
      const error = new Error('Request failed');
      error.status = response.status;
      throw error;
    }
    return response.status===204?null:response.json();
  }

  return {
    async signUp(email,password,profile) {
      await request('/auth/v1/signup',{method:'POST',body:{email,password,data:profile}});
    },
    async confirmEmail(tokenHash) {
      await request('/auth/v1/verify',{method:'POST',body:{type:'signup',token_hash:tokenHash}});
    },
    async signIn(email,password) {
      session=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
      revision=undefined;
      return session.user.user_metadata?.firstName ? session.user.user_metadata : undefined;
    },
    async signOut() {
      try {
        if (session) await request('/auth/v1/logout?scope=local',{method:'POST'});
      } finally {
        session=undefined;
        revision=undefined;
      }
    },
    async load() {
      const [row]=await request(endpoint+'?select=revision,snapshot&limit=1');
      revision=row?.revision;
      return row?.snapshot;
    },
    async save(snapshot) {
      const query= new URLSearchParams({owner_id:'eq.'+session.user.id,revision:'eq.'+revision});
      try {
        const [row]=await request(revision===undefined?endpoint:endpoint+'?'+query,{
          method:revision===undefined?'POST':'PATCH',
          prefer:'return=representation',
          body:revision===undefined?{owner_id:session.user.id,snapshot}:{revision:revision+1,snapshot}
        });
        if (!row) return false;
        revision=row.revision;
        return true;
      } catch (error) {
        if (error.status===409) return false;
        throw error;
      }
    }
  };
}
