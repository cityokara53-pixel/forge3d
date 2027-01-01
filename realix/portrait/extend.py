from pathlib import Path
src=Path('../bench/fast.cpp').read_text()
header=src[:src.index('int main(')].replace('S = 2048','S = 1024').replace('mask.alpha[v * mask.width + u] > 100','mask.alpha[v * mask.width + u] > 85')
reader=src[src.index('  input.open'):src.index('  auto start =')].replace('argv[1]','"lights.dat"')
Path('realix.h').write_text(header)
Path('scene.inc').write_text(reader)
header=header.replace('void raster(const View &v, vector<Pixel> &buffer) {','''vector<Pixel> under;
bool layered=false;
void raster(const View &v, vector<Pixel> &buffer) {
  if(layered)under.assign(v.width*v.height,Pixel{});''').replace('out = {z, u, t, i};','''{
              if(layered && (f.mesh==2 || f.mesh==3 || f.mesh>=8) && out.face>=0 && faces[out.face].mesh<8 && faces[out.face].mesh!=2 && faces[out.face].mesh!=3) under[y*w+x]=out;
              out = {z,u,t,i};
            }''')
Path('realix.h').write_text(header)
