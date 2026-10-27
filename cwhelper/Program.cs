// cwhelper: the game-file side of Convert Lab, built on CodeWalker.Core.
//
//   cwhelper awc <in.awc.xml> <wav folder> <out.awc>   sound bank from CodeWalker XML + mono PCM .wav files
//   cwhelper rel <in.rel.xml> <out.rel>                 sound data (.dat54.rel) from CodeWalker XML
//   cwhelper inspect <file.awc|file.rel> [names]        what a file holds, as JSON (names: comma list to resolve)
//   cwhelper toxml <game file> <out folder> [nowav]     CodeWalker XML of a ymap, ytyp, ymt, ycd, ynd, ynv, rel, awc, ytd...
//   cwhelper fromxml <file.<ext>.xml> <out file>        and back (a .ytd / .awc reads its folder of .dds / .wav beside the xml)
//   cwhelper rpf <file.rpf> <out folder> [gta folder]   unpacks an RPF and the RPFs inside it (the game folder only for its keys)
//   cwhelper mkrpf <folder> <out.rpf>                   tests only: an OPEN RPF of a folder (subfolders named *.rpf nest)
//   cwhelper version
//
// Each command prints one JSON line on stdout; errors go to stderr with exit code 1.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Xml;
using CodeWalker.GameFiles;

static class Program
{
    public const string Version = "0.2.0";

    static int Main(string[] args)
    {
        // CodeWalker writes notes to stdout in places; stdout is kept for the one JSON line.
        var stdout = Console.Out;
        Console.SetOut(Console.Error);

        try
        {
            object result = (args.Length > 0 ? args[0] : "") switch
            {
                "awc" when args.Length == 4 => BuildAwc(args[1], args[2], args[3]),
                "rel" when args.Length == 3 => BuildRel(args[1], args[2]),
                "inspect" when args.Length >= 2 => Inspect(args[1], args.Length > 2 ? args[2] : ""),
                "toxml" when args.Length >= 3 => ToXml(args[1], args[2], args.Length > 3 && args[3] == "nowav"),
                "fromxml" when args.Length == 3 => FromXml(args[1], args[2]),
                "rpf" when args.Length >= 3 => Unpack(args[1], args[2], args.Length > 3 ? args[3] : null),
                "mkrpf" when args.Length == 3 => MakeRpf(args[1], args[2]),
                "version" => new { version = Version },
                _ => throw new ArgumentException("usage: cwhelper awc|rel|inspect|toxml|fromxml|rpf|version (see Program.cs)"),
            };

            stdout.WriteLine(JsonSerializer.Serialize(result));
            stdout.Flush();
            return 0;
        }
        catch (Exception ex)
        {
            // A broken XML names its line, which the app shows on the file's row.
            if (ex is XmlException xe) Console.Error.WriteLine($"Bad XML · line {xe.LineNumber}: {xe.Message}");
            else Console.Error.WriteLine(ex is ArgumentException || ex is InvalidDataException ? ex.Message : ex.ToString());
            return 1;
        }
    }

    static object BuildAwc(string xmlPath, string wavFolder, string outPath)
    {
        var doc = new XmlDocument();
        doc.Load(xmlPath);

        var awc = new AwcFile();
        awc.ReadXml(doc.DocumentElement, wavFolder);

        // ReadXml swallows a bad .wav (AwcStream.ReadXml catches everything), leaving a stream
        // with no data. Read each one again here so the real reason reaches the app.
        var items = doc.DocumentElement.SelectNodes("Streams/Item");
        int expected = items?.Count ?? 0;
        foreach (var stream in awc.Streams ?? Array.Empty<AwcStream>())
        {
            if ((stream.DataChunk?.Data?.Length ?? 0) > 0) continue;

            string file = FileNameFor(items, stream);
            try
            {
                stream.ParseWavFile(File.ReadAllBytes(Path.Combine(wavFolder, file)));
            }
            catch (Exception ex)
            {
                throw new InvalidDataException($"{file}: {ex.Message}");
            }
            throw new InvalidDataException($"{file}: CodeWalker read no sound from it");
        }

        if ((awc.Streams?.Length ?? 0) != expected)
            throw new InvalidDataException($"the sound bank has {awc.Streams?.Length ?? 0} sounds, expected {expected}");

        byte[] data = awc.Save();
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(outPath)));
        File.WriteAllBytes(outPath, data);

        // Read the written file back, as the game will.
        var check = new AwcFile();
        check.Load(data, Entry(outPath));
        if (!string.IsNullOrEmpty(check.ErrorMessage)) throw new InvalidDataException("the written .awc does not read back: " + check.ErrorMessage);
        if ((check.Streams?.Length ?? 0) != expected) throw new InvalidDataException($"the written .awc reads back with {check.Streams?.Length ?? 0} sounds, expected {expected}");

        return new { streams = expected, bytes = data.Length };
    }

    static string FileNameFor(XmlNodeList items, AwcStream stream)
    {
        if (items == null) return stream.Name ?? "a sound";

        foreach (XmlNode item in items)
        {
            string name = item.SelectSingleNode("Name")?.InnerText ?? "";
            if ((JenkHash.GenHash(name.ToLowerInvariant()) & 0x1FFFFFFF) == (stream.Hash.Hash & 0x1FFFFFFF))
                return item.SelectSingleNode("FileName")?.InnerText ?? name + ".wav";
        }
        return stream.Name ?? "a sound";
    }

    static object BuildRel(string xmlPath, string outPath)
    {
        var doc = new XmlDocument();
        doc.Load(xmlPath);

        RelFile rel = XmlRel.GetRel(doc) ?? throw new InvalidDataException("CodeWalker could not read the sound data XML");
        byte[] data = rel.Save();
        if (data == null || data.Length == 0) throw new InvalidDataException("CodeWalker wrote empty sound data");

        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(outPath)));
        File.WriteAllBytes(outPath, data);

        var check = new RelFile();
        check.Load(data, null);
        return new { items = check.RelDatas?.Length ?? 0, bytes = data.Length };
    }

    static object Inspect(string path, string names)
    {
        foreach (var n in names.Split(',', StringSplitOptions.RemoveEmptyEntries))
            JenkIndex.Ensure(n.Trim().ToLowerInvariant());

        byte[] data = File.ReadAllBytes(path);

        if (path.EndsWith(".awc", StringComparison.OrdinalIgnoreCase))
        {
            var awc = new AwcFile();
            awc.Load(data, Entry(path));
            if (!string.IsNullOrEmpty(awc.ErrorMessage)) throw new InvalidDataException(awc.ErrorMessage);

            var streams = (awc.Streams ?? Array.Empty<AwcStream>()).Select(s => new
            {
                name = s.Name,
                hash = s.Hash.Hash & 0x1FFFFFFF,
                samples = s.FormatChunk?.Samples ?? 0,
                rate = s.FormatChunk?.SamplesPerSecond ?? 0,
                bytes = s.DataChunk?.Data?.Length ?? 0,
            }).ToList();

            return new { streams };
        }

        var rel = new RelFile();
        rel.Load(data, null);
        var items = new List<string>();
        foreach (var d in rel.RelDatas ?? Array.Empty<RelData>())
            items.Add(JenkIndex.TryGetString(d.NameHash.Hash) ?? d.Name ?? d.NameHash.Hash.ToString());

        return new { type = rel.RelType.ToString(), items };
    }

    /// A loose file as CodeWalker's explorer opens one: a resource (RSC7) is decompressed and gets a
    /// resource entry, anything else a binary entry (ExploreForm.CreateFileEntry).
    static RpfFileEntry LooseEntry(string path, ref byte[] data)
    {
        string name = Path.GetFileName(path);
        RpfFileEntry e;

        if (data.Length > 4 && BitConverter.ToUInt32(data, 0) == 0x37435352)
        {
            e = RpfFile.CreateResourceFileEntry(ref data, 0);
            data = ResourceBuilder.Decompress(data);
        }
        else
        {
            e = new RpfBinaryFileEntry { FileSize = (uint)data.Length, FileUncompressedSize = (uint)data.Length };
        }

        e.Name = name;
        e.NameLower = name.ToLowerInvariant();
        e.NameHash = JenkHash.GenHash(e.NameLower);
        e.ShortNameHash = JenkHash.GenHash(Path.GetFileNameWithoutExtension(e.NameLower));
        e.Path = path;
        return e;
    }

    static object ToXml(string path, string outFolder, bool noWav)
    {
        byte[] data = File.ReadAllBytes(path);
        var entry = LooseEntry(path, ref data);
        bool sidecar = entry.NameLower.EndsWith(".awc") ? !noWav : true;

        Directory.CreateDirectory(outFolder);

        // Textures (.ytd, models) and sounds (.awc) go in a folder named after the file, beside the xml.
        string xml = MetaXml.GetXml(entry, data, out string xmlName, sidecar ? outFolder : "");
        if (string.IsNullOrEmpty(xml)) throw new InvalidDataException($"CodeWalker cannot turn {entry.Name} into XML");

        string outPath = Path.Combine(outFolder, xmlName);
        File.WriteAllText(outPath, xml);

        string folder = Path.Combine(outFolder, entry.GetShortName());
        return new { xml = outPath, folder = sidecar && Directory.Exists(folder) ? folder : null, items = CountItems(xml) };
    }

    /// Entities in a ymap, archetypes in a ytyp, items elsewhere: a rough count for the app's summary.
    static int CountItems(string xml)
    {
        int n = 0;
        foreach (var tag in new[] { "<Item type=\"CEntityDef\"", "<Item type=\"CBaseArchetypeDef\"", "<Item type=\"CMloArchetypeDef\"", "<Item type=\"CTimeArchetypeDef\"" })
        {
            for (int i = xml.IndexOf(tag, StringComparison.Ordinal); i >= 0; i = xml.IndexOf(tag, i + tag.Length, StringComparison.Ordinal)) n++;
        }
        return n;
    }

    static object FromXml(string xmlPath, string outPath)
    {
        string nameLower = Path.GetFileName(xmlPath).ToLowerInvariant();
        if (!nameLower.EndsWith(".xml") || nameLower.IndexOf('.') == nameLower.LastIndexOf('.'))
            throw new InvalidDataException("Name it like the game file plus .xml (vinewood.ymap.xml), so the type is known");

        var format = XmlMeta.GetXMLFormat(nameLower, out int trim);
        string withoutXml = xmlPath.Substring(0, xmlPath.Length - trim);
        // The folder of .dds / .wav files: the game file's name without its extension, beside the xml.
        string inputFolder = Path.Combine(Path.GetDirectoryName(Path.GetFullPath(withoutXml)), Path.GetFileNameWithoutExtension(withoutXml));

        var doc = new XmlDocument();
        doc.LoadXml(File.ReadAllText(xmlPath));

        byte[] data = XmlMeta.GetData(doc, format, inputFolder);
        if (data == null || data.Length == 0) throw new InvalidDataException("CodeWalker could not build the file from this XML");

        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(outPath)));
        File.WriteAllBytes(outPath, data);
        return new { bytes = data.Length, format = format.ToString() };
    }

    static object Unpack(string rpfPath, string outFolder, string gtaFolder)
    {
        if (!string.IsNullOrEmpty(gtaFolder)) GTA5Keys.LoadFromPath(gtaFolder, false, null);

        var root = new RpfFile(Path.GetFullPath(rpfPath), Path.GetFileName(rpfPath));
        string error = null;
        root.ScanStructure(_ => { }, e => error ??= e);

        if (root.AllEntries == null)
        {
            bool encrypted = root.Encryption == RpfEncryption.NG || root.Encryption == RpfEncryption.AES;
            if (encrypted && string.IsNullOrEmpty(gtaFolder))
                throw new InvalidDataException("NEEDS_KEYS: this RPF is encrypted for the game; its keys are read from your GTA V folder");
            throw new InvalidDataException("CodeWalker could not read this RPF" + (error != null ? ": " + error.Split('\n')[0] : ""));
        }

        var files = new List<string>();
        Extract(root, Path.GetFullPath(outFolder), files);
        return new { encryption = root.Encryption.ToString(), files };
    }

    static void Extract(RpfFile rpf, string outFolder, List<string> files)
    {
        foreach (var entry in rpf.AllEntries)
        {
            if (entry is not RpfFileEntry fe) continue;
            // A nested RPF is walked as its own archive below, not written out as a file.
            if (fe.NameLower.EndsWith(".rpf")) continue;

            byte[] data = rpf.ExtractFile(fe);
            if (data == null) continue;

            // Resources are stored compressed with an RSC7 header, as the game streams them.
            if (fe is RpfResourceFileEntry re) data = ResourceBuilder.AddResourceHeader(re, ResourceBuilder.Compress(data));

            // Inner path without the root archive's name: x64\vehicles.rpf\car.yft. Path is lower case, so the
            // folders are, and the file keeps its own case.
            string inner = fe.Path;
            int cut = inner.IndexOf('\\');
            inner = cut >= 0 ? inner.Substring(cut + 1) : inner;
            string dir = Path.GetDirectoryName(inner) ?? "";
            string rel = Path.Combine(dir, fe.Name);
            string target = Path.Combine(outFolder, rel);

            Directory.CreateDirectory(Path.GetDirectoryName(target));
            File.WriteAllBytes(target, data);
            files.Add(rel.Replace('\\', '/'));
        }

        foreach (var child in rpf.Children ?? new List<RpfFile>()) Extract(child, outFolder, files);
    }

    /// Tests only: packs a folder as an OPEN RPF, a subfolder named *.rpf as an RPF inside it, so the
    /// addon vehicle tool can be tested on a dlc.rpf shaped like a real one.
    static object MakeRpf(string folder, string outPath)
    {
        string full = Path.GetFullPath(outPath);
        if (File.Exists(full)) File.Delete(full);
        Directory.CreateDirectory(Path.GetDirectoryName(full));

        var rpf = RpfFile.CreateNew(Path.GetDirectoryName(full), Path.GetFileName(full));
        Fill(rpf.Root, folder);
        return new { rpf = full };
    }

    static void Fill(RpfDirectoryEntry target, string folder)
    {
        foreach (var sub in Directory.GetDirectories(folder))
        {
            string name = Path.GetFileName(sub);
            var inner = name.EndsWith(".rpf", StringComparison.OrdinalIgnoreCase)
                ? RpfFile.CreateNew(target, name).Root
                : RpfFile.CreateDirectory(target, name);
            Fill(inner, sub);
        }

        foreach (var file in Directory.GetFiles(folder)) RpfFile.CreateFile(target, Path.GetFileName(file), File.ReadAllBytes(file));
    }

    static RpfFileEntry Entry(string path)
    {
        string name = Path.GetFileName(path);
        return new RpfBinaryFileEntry { Name = name, NameLower = name.ToLowerInvariant() };
    }
}
