// Hub Visualizer - feito por Nort0n - https://github.com/Nortonsdev/hub-visualizer
// Exporta sprites em PNG, JPEG e OBD (Object Builder v3, cliente 10.98), uma por vez ou em lote.
using System; using System.Collections.Generic; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Imaging;
using System.IO; using System.Linq; using System.Runtime.InteropServices; using System.Text; using System.Threading.Tasks;
using System.Web.Script.Serialization; using System.Windows.Forms;

namespace HubVisualizer {
  class Exportador {
    readonly Func<Cliente> cliente; readonly Func<string, int, string> nome;
    string ultimaPasta;
    volatile bool ocupado;
    public static readonly string[] Cats = Cliente.Cats;

    public Exportador(Func<Cliente> cliente, Func<string, int, string> nome) { this.cliente = cliente; this.nome = nome; }

    JavaScriptSerializer Json() { return new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 64 }; }

    Cliente Aberto() { var c = cliente(); if (c == null) throw new Exception("Nenhum cliente aberto."); return c; }
    static Objeto Obj(Cliente c, string cat, int id) {
      int k = Array.IndexOf(Cats, cat); if (k < 0) throw new Exception("Categoria inválida: " + cat);
      Objeto o; if (!c.Objetos[k].TryGetValue(id, out o) || o.Vazio) throw new Exception(cat + " #" + id + " não tem sprite.");
      return o;
    }
    public string Nome(string cat, int id) { return nome(cat, id) ?? ""; }
    static string Limpo(string s) {
      var inv = Path.GetInvalidFileNameChars(); var sb = new StringBuilder();
      foreach (var ch in s ?? "") sb.Append(inv.Contains(ch) ? '_' : ch);
      return sb.ToString().Trim().TrimEnd('.');
    }
    public static string Ext(string fmt) { return fmt == "jpeg" ? ".jpg" : fmt == "obd" ? ".obd" : ".png"; }
    public string NomeArquivo(string cat, int id, string fmt, string nome) {
      if (string.IsNullOrEmpty(nome)) nome = Nome(cat, id);
      nome = Limpo(nome);
      return id + (nome.Length > 0 ? " - " + nome : "") + Ext(fmt);
    }
    static Color Fundo(string f) {
      if (f == "branco") return Color.White;
      if (f == "magenta") return Color.FromArgb(255, 0, 255);
      return Color.FromArgb(32, 32, 32); // escuro neutro (padrao)
    }

    // [sheet] formato do Object Builder: cada COLUNA e uma direcao (cima, direita, baixo, esquerda) e cada LINHA um quadro.
    // Internamente a imagem e guardada ao contrario (linha = direcao, coluna = quadro); aqui so muda a ordem das celulas.
    static Bitmap SheetObjectBuilder(Bitmap src, int cw, int ch, int linhas, int quadros, int colunas) {
      int total = linhas * quadros; var dst = new Bitmap(cw * colunas, ch * ((total + colunas - 1) / colunas), PixelFormat.Format32bppArgb);
      using (var g = Graphics.FromImage(dst)) {
        g.Clear(Color.Transparent); g.CompositingMode = CompositingMode.SourceCopy;
        g.InterpolationMode = InterpolationMode.NearestNeighbor; g.PixelOffsetMode = PixelOffsetMode.Half;
        for (int f = 0; f < quadros; f++) for (int l = 0; l < linhas; l++) {
          int n = f * linhas + l;
          g.DrawImage(src, new Rectangle(n % colunas * cw, n / colunas * ch, cw, ch), new Rectangle(f * cw, l * ch, cw, ch), GraphicsUnit.Pixel);
        }
      }
      return dst;
    }

    // ---------- exportacao ----------
    public void Exportar(string cat, int id, string fmt, string destino, string modo, int escala, string fundo) {
      if (Array.IndexOf(Cats, cat) < 0) throw new Exception("Categoria invalida: " + cat);
      fmt = (fmt ?? "png").ToLowerInvariant(); if (fmt == "jpg") fmt = "jpeg";
      if (fmt != "png" && fmt != "jpeg" && fmt != "obd") throw new Exception("Formato inválido: " + fmt);
      if (escala < 1 || escala > 16) escala = 1;
      var cli = Aberto(); var ob = Obj(cli, cat, id); int tw, th; var rgba = cli.Sheet(ob, out tw, out th);
      if (fmt == "obd") {
        string tmpo = destino + ".tmp"; File.WriteAllBytes(tmpo, Obd(cat, ob, cli.Tile, rgba, tw));
        if (File.Exists(destino)) File.Delete(destino);
        File.Move(tmpo, destino); return;
      }
      using (var bruto = ParaBitmap(rgba, tw, th))
      using (var src = modo == "sheet" ? SheetObjectBuilder(bruto, ob.W * cli.Tile, ob.H * cli.Tile, ob.Linhas, ob.Quadros, Math.Max(1, ob.PX * Math.Max(1, ob.PZ) * ob.Camadas)) : bruto) {
        Rectangle r;
        if (modo == "sheet") r = new Rectangle(0, 0, src.Width, src.Height);
        else {
          int cw = ob.W * cli.Tile, ch = ob.H * cli.Tile, px = ob.PX, py = ob.PY;
          int x = 0, y = 0;                                           // mesmo padrao exibido no visualizador
          if (cat == "outfits" && px >= 3) x = 2;                     // outfit olhando para o sul
          else if (cat == "missiles" && px == 3 && py == 3) { x = 2; y = 1; }  // missil indo para o leste
          int row = (y * px + x) * ob.Camadas;
          r = new Rectangle(0, row * ch, cw, ch);
          if (modo == "recorte") r = new Rectangle(ob.X0, row * ch + ob.Y0, ob.X1 - ob.X0, ob.Y1 - ob.Y0);
        }
        int W = r.Width * escala, H = r.Height * escala;
        bool jpg = fmt == "jpeg";
        using (var dst = new Bitmap(W, H, jpg ? PixelFormat.Format24bppRgb : PixelFormat.Format32bppArgb)) {
          using (var g = Graphics.FromImage(dst)) {
            g.Clear(jpg ? Fundo(fundo) : Color.Transparent);
            g.InterpolationMode = InterpolationMode.NearestNeighbor; g.PixelOffsetMode = PixelOffsetMode.Half;
            g.CompositingMode = jpg ? CompositingMode.SourceOver : CompositingMode.SourceCopy;
            using (var ia = new ImageAttributes()) {
              ia.SetWrapMode(WrapMode.TileFlipXY);
              g.DrawImage(src, new Rectangle(0, 0, W, H), r.X, r.Y, r.Width, r.Height, GraphicsUnit.Pixel, ia);
            }
          }
          string tmp = destino + ".tmp";
          if (jpg) {
            var enc = ImageCodecInfo.GetImageEncoders().First(e => e.FormatID == ImageFormat.Jpeg.Guid);
            using (var ps = new EncoderParameters(1)) { ps.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 95L); dst.Save(tmp, enc, ps); }
          } else dst.Save(tmp, ImageFormat.Png);
          if (File.Exists(destino)) File.Delete(destino); // destino confirmado pelo usuario (dialogo/sobrescrever)
          File.Move(tmp, destino);
        }
      }
    }
    // ---------- OBD v3 (Object Builder, cliente 10.98) ----------
    const int TILE = 32;
    static readonly HashSet<int> FlagU16 = new HashSet<int> { 0x00, 0x08, 0x09, 0x1A, 0x1D, 0x1E, 0x21, 0x23 };
    static readonly HashSet<int> FlagFour = new HashSet<int> { 0x16, 0x19 };
    static readonly HashSet<int> FlagVisual = new HashSet<int> { 0x16, 0x19, 0x1A, 0x1C };   // nao-itens: luz, deslocamento, elevacao, animacao continua

    static int I(object o) { return Convert.ToInt32(o); }
    static void U16(MemoryStream ms, int v) { ms.WriteByte((byte)(v & 255)); ms.WriteByte((byte)((v >> 8) & 255)); }
    static void U32(MemoryStream ms, uint v) { var b = BitConverter.GetBytes(v); ms.Write(b, 0, 4); }

    static byte[] ObdFlags(string cat, Dictionary<int, object> attrs) {
      var lista = new List<KeyValuePair<int, byte[]>>();
      foreach (var kv in attrs) {
        int a = kv.Key; object v = kv.Value;
        if (cat != "items" && !FlagVisual.Contains(a)) continue;
        var ms = new MemoryStream();
        if (a == 0xFF) continue;
        if (FlagU16.Contains(a)) U16(ms, I(v));
        else if (FlagFour.Contains(a)) { var l = ((System.Collections.IEnumerable)v).Cast<object>().Select(I).ToArray(); U16(ms, l[0]); U16(ms, l[1]); }
        else if (a == 0x22) {  // market: categoria, trade_as, show_as, nome, profissao, nivel
          var l = ((System.Collections.IEnumerable)v).Cast<object>().ToArray();
          var nb = Encoding.GetEncoding(28591).GetBytes(Convert.ToString(l[3]));
          U16(ms, I(l[0])); U16(ms, I(l[1])); U16(ms, I(l[2])); U16(ms, nb.Length); ms.Write(nb, 0, nb.Length); U16(ms, I(l[4])); U16(ms, I(l[5]));
        }
        else if (a <= 0x26 || a == 0xFE) { /* flag simples, sem dados */ }
        else continue;
        lista.Add(new KeyValuePair<int, byte[]>(a, ms.ToArray()));
      }
      lista.Sort((x, y) => x.Key.CompareTo(y.Key));
      // Object Builder grava so um de ground / ground border / on bottom / on top
      bool g = false; var outp = new MemoryStream();
      foreach (var kv in lista) {
        if (kv.Key <= 3) { if (g) continue; g = true; }
        outp.WriteByte((byte)kv.Key); outp.Write(kv.Value, 0, kv.Value.Length);
      }
      outp.WriteByte(0xFF);
      return outp.ToArray();
    }

    // Sprites de 64/128 px viram blocos de sprites de 32 px (o OBD v3 so guarda 32x32); desenha identico.
    static byte[] Obd(string cat, Objeto ob, int tile, byte[] rgba, int sheetW) {
      int f32 = tile / TILE, w = ob.W * f32, h = ob.H * f32, W = w * TILE, H = h * TILE;
      long n = (long)w * h * ob.Linhas * ob.Quadros;
      if (n > 4096) throw new Exception("O formato OBD aceita no máximo 4096 sprites de 32 px e este objeto tem " + n + ".");
      if (w > 255 || h > 255) throw new Exception("Objeto grande demais para o formato OBD.");
      byte[] fl = ObdFlags(cat, ob.Flags); var o = new MemoryStream();
      U16(o, 300); U16(o, 1098); o.WriteByte((byte)(Array.IndexOf(Cats, cat) + 1)); U32(o, (uint)(9 + fl.Length)); o.Write(fl, 0, fl.Length);
      if (cat == "outfits") { o.WriteByte(1); o.WriteByte(1); }   // 1 grupo de quadros, tipo 1
      o.WriteByte((byte)w); o.WriteByte((byte)h); if (w > 1 || h > 1) o.WriteByte((byte)Math.Min(255, Math.Max(W, H)));
      foreach (int v in new[] { ob.Camadas, ob.PX, ob.PY, ob.PZ, ob.Quadros }) o.WriteByte((byte)v);
      if (ob.Quadros > 1) { o.WriteByte(0); U32(o, 0); o.WriteByte(0); for (int f = 0; f < ob.Quadros; f++) { U32(o, (uint)ob.Ms); U32(o, (uint)ob.Ms); } }
      uint novo = 1; var argb = new byte[TILE * TILE * 4];
      for (int f = 0; f < ob.Quadros; f++) for (int row = 0; row < ob.Linhas; row++) for (int hh = 0; hh < h; hh++) for (int ww = 0; ww < w; ww++) {
        int X = f * W + W - (ww + 1) * TILE, Y = row * H + H - (hh + 1) * TILE; bool vazio = true;
        for (int ty = 0; ty < TILE; ty++) for (int tx = 0; tx < TILE; tx++) {
          int s = ((Y + ty) * sheetW + X + tx) * 4, d = (ty * TILE + tx) * 4; byte A = rgba[s + 3];
          if (A == 0) argb[d] = argb[d + 1] = argb[d + 2] = argb[d + 3] = 0;
          else { argb[d] = A; argb[d + 1] = rgba[s]; argb[d + 2] = rgba[s + 1]; argb[d + 3] = rgba[s + 2]; vazio = false; }
        }
        U32(o, vazio ? 0u : novo++); U32(o, 4096); o.Write(argb, 0, argb.Length);
      }
      return Lzma.Encode(o.ToArray());
    }

    static Bitmap ParaBitmap(byte[] rgba, int w, int h) {
      var b = new Bitmap(w, h, PixelFormat.Format32bppArgb); var bgra = new byte[rgba.Length];
      for (int i = 0; i < rgba.Length; i += 4) { bgra[i] = rgba[i + 2]; bgra[i + 1] = rgba[i + 1]; bgra[i + 2] = rgba[i]; bgra[i + 3] = rgba[i + 3]; }
      var bd = b.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
      try { Marshal.Copy(bgra, 0, bd.Scan0, bgra.Length); } finally { b.UnlockBits(bd); }
      return b;
    }

    // ---------- mensagens da interface ----------
    string Resp(string tipo, string msg, Dictionary<string, object> extra = null) {
      var d = new Dictionary<string, object> { { "tipo", tipo }, { "msg", msg } };
      if (extra != null) foreach (var kv in extra) d[kv.Key] = kv.Value;
      return Json().Serialize(d);
    }
    static string S(Dictionary<string, object> d, string k, string def) { object v; return d.TryGetValue(k, out v) && v != null ? Convert.ToString(v) : def; }

    public void Mensagem(Form owner, string msg, Action<string> responder) {
      Dictionary<string, object> q;
      try { q = Json().Deserialize<Dictionary<string, object>>(msg); } catch { return; }
      string acao = S(q, "acao", "");
      try {
        if (acao == "baixar") Baixar(owner, q, responder);
        else if (acao == "lote") Lote(owner, q, responder);
      } catch (Exception e) { responder(Resp("erro", e.Message)); }
    }

    void Baixar(Form owner, Dictionary<string, object> q, Action<string> responder) {
      string cat = S(q, "cat", "items"), fmt = S(q, "fmt", "png"), modo = S(q, "modo", "sprite"), fundo = S(q, "fundo", "escuro"), nome = S(q, "nome", "");
      int id = int.Parse(S(q, "id", "-1")), escala = int.Parse(S(q, "escala", "1"));
      using (var dlg = new SaveFileDialog()) {
        dlg.Title = "Baixar sprite - " + cat + " #" + id;
        dlg.FileName = NomeArquivo(cat, id, fmt, nome);
        dlg.Filter = fmt == "jpeg" ? "Imagem JPEG (*.jpg)|*.jpg" : fmt == "obd" ? "Object Builder Data (*.obd)|*.obd" : "Imagem PNG (*.png)|*.png";
        dlg.DefaultExt = Ext(fmt).TrimStart('.'); dlg.AddExtension = true; dlg.OverwritePrompt = true;
        if (ultimaPasta != null && Directory.Exists(ultimaPasta)) dlg.InitialDirectory = ultimaPasta;
        if (dlg.ShowDialog(owner) != DialogResult.OK) { responder(Resp("cancelado", "Cancelado.")); return; }
        ultimaPasta = Path.GetDirectoryName(dlg.FileName);
        Exportar(cat, id, fmt, dlg.FileName, modo, escala, fundo);
        responder(Resp("ok", "Salvo: " + dlg.FileName, new Dictionary<string, object> { { "arquivo", dlg.FileName } }));
      }
    }

    static List<int> Ids(Dictionary<string, object> q) {
      object ol; q.TryGetValue("ids", out ol);
      var en = ol as System.Collections.IEnumerable;
      return en == null || ol is string ? new List<int>() : en.Cast<object>().Select(x => Convert.ToInt32(x)).Distinct().ToList();
    }
    int ExecutarLote(string cat, string fmt, string modo, int escala, string fundo, string pasta, List<KeyValuePair<int, string>> alvos, bool sobrescrever, Action<string> responder) {
      int ok = 0, pulados = 0, total = alvos.Count; var erros = new List<string>();
      for (int n = 0; n < total; n++) {
        var a = alvos[n];
        try {
          if (!sobrescrever && File.Exists(a.Value)) pulados++;
          else { Exportar(cat, a.Key, fmt, a.Value, modo, escala, fundo); ok++; }
        } catch (Exception e) { erros.Add("#" + a.Key + ": " + e.Message); }
        if (n % 25 == 0 || n == total - 1) responder(Resp("progresso", (n + 1) + "/" + total, new Dictionary<string, object> { { "feito", n + 1 }, { "total", total } }));
      }
      if (erros.Count > 0) try { File.WriteAllLines(Path.Combine(pasta, "erros-exportacao.txt"), erros); } catch {}
      responder(Resp(erros.Count > 0 ? "erro" : "ok", ok + " exportado(s)" + (pulados > 0 ? ", " + pulados + " pulado(s)" : "") + (erros.Count > 0 ? ", " + erros.Count + " erro(s) (ver erros-exportacao.txt)" : "") + " em " + pasta,
        new Dictionary<string, object> { { "pasta", pasta } }));
      return erros.Count;
    }

    void Lote(Form owner, Dictionary<string, object> q, Action<string> responder) {
      if (ocupado) { responder(Resp("erro", "Já existe uma exportação em andamento.")); return; }
      string cat = S(q, "cat", "items"), fmt = S(q, "fmt", "png"), modo = S(q, "modo", "sprite"), fundo = S(q, "fundo", "escuro");
      int escala = int.Parse(S(q, "escala", "1"));
      var ids = Ids(q);
      if (ids.Count == 0) { responder(Resp("erro", "Nenhum item na lista.")); return; }
      string pasta;
      using (var f = new FolderBrowserDialog { Description = "Pasta de destino para " + ids.Count + " arquivo(s) " + fmt.ToUpperInvariant() + " (" + cat + ")", ShowNewFolderButton = true }) {
        if (ultimaPasta != null && Directory.Exists(ultimaPasta)) f.SelectedPath = ultimaPasta;
        if (f.ShowDialog(owner) != DialogResult.OK) { responder(Resp("cancelado", "Cancelado.")); return; }
        pasta = f.SelectedPath;
      }
      ultimaPasta = pasta;
      var alvos = ids.Select(i => new KeyValuePair<int, string>(i, Path.Combine(pasta, NomeArquivo(cat, i, fmt, null)))).ToList();
      int existentes = alvos.Count(a => File.Exists(a.Value));
      bool sobrescrever = false;
      if (existentes > 0) {
        var r = MessageBox.Show(owner, existentes + " arquivo(s) já existem na pasta.\n\nSim = sobrescrever\nNão = pular os existentes\nCancelar = cancelar", "Baixar sprites", MessageBoxButtons.YesNoCancel, MessageBoxIcon.Question);
        if (r == DialogResult.Cancel) { responder(Resp("cancelado", "Cancelado.")); return; }
        sobrescrever = r == DialogResult.Yes;
      }
      ocupado = true;
      Task.Run(() => {
        try { ExecutarLote(cat, fmt, modo, escala, fundo, pasta, alvos, sobrescrever, responder); }
        catch (Exception e) { responder(Resp("erro", e.Message)); }
        finally { ocupado = false; }
      });
    }
  }

  // LZMA no formato do Flash/Object Builder: 5 bytes de propriedades + 8 bytes de tamanho + fluxo LZMA

  static class Lzma {
    public static byte[] Encode(byte[] plain) {
      var enc = new SevenZip.Compression.LZMA.Encoder();
      SevenZip.CoderPropID[] ids = { SevenZip.CoderPropID.DictionarySize, SevenZip.CoderPropID.PosStateBits, SevenZip.CoderPropID.LitContextBits,
        SevenZip.CoderPropID.LitPosBits, SevenZip.CoderPropID.Algorithm, SevenZip.CoderPropID.NumFastBytes, SevenZip.CoderPropID.MatchFinder, SevenZip.CoderPropID.EndMarker };
      object[] vals = { 1 << 20, 2, 3, 0, 2, 128, "bt4", false };
      enc.SetCoderProperties(ids, vals);
      using (var outp = new MemoryStream()) using (var inp = new MemoryStream(plain)) {
        enc.WriteCoderProperties(outp);
        outp.Write(BitConverter.GetBytes((long)plain.Length), 0, 8);
        enc.Code(inp, outp, plain.Length, -1, null);
        return outp.ToArray();
      }
    }
  }
}
