// Turns src/ into one Luau chunk that (re)creates the scripts in the open Studio place.
const fs=require('fs'),path=require('path'),r=path.join(__dirname,'..','src');
const L=(s)=>{let q='=====';return `[${q}[\n${s}]${q}]`};
const rd=f=>fs.readFileSync(path.join(r,f),'utf8');
let o=`local function folder(p,n) local f=p:FindFirstChild(n) or Instance.new("Folder"); f.Name=n; f.Parent=p; return f end
local function put(p,c,n,s) local x=p:FindFirstChild(n); if x and x.ClassName~=c then x:Destroy(); x=nil end; x=x or Instance.new(c); x.Name=n; x.Source=s; x.Parent=p end
local shared=folder(game.ReplicatedStorage,"Shared")\n`;
for(const f of fs.readdirSync(path.join(r,'shared')))o+=`put(shared,"ModuleScript","${f.replace(/(\.server|\.client)?\.luau$/,'')}",${L(rd('shared/'+f))})\n`;
for(const f of fs.readdirSync(path.join(r,'server')))o+=`put(game.ServerScriptService,"Script","${f.replace(/(\.server|\.client)?\.luau$/,'')}",${L(rd('server/'+f))})\n`;
for(const f of fs.readdirSync(path.join(r,'client')))o+=`put(game.StarterPlayer.StarterPlayerScripts,"LocalScript","${f.replace(/(\.server|\.client)?\.luau$/,'')}",${L(rd('client/'+f))})\n`;
o+='return "installed"';
fs.writeFileSync(path.join(process.argv[2]||__dirname,'install.gen.luau'),o);
