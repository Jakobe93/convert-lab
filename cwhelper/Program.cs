// cwhelper: the game-file side of Convert Lab, built on CodeWalker.Core.
//
//   cwhelper awc <in.awc.xml> <wav folder> <out.awc>   sound bank from CodeWalker XML + mono PCM .wav files
//   cwhelper rel <in.rel.xml> <out.rel>                 sound data (.dat54.rel) from CodeWalker XML
//   cwhelper inspect <file.awc|file.rel> [names]        what a file holds, as JSON (names: comma list to resolve)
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
    public const string Version = "0.1.0";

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
                "version" => new { version = Version },
                _ => throw new ArgumentException("usage: cwhelper awc <xml> <wavs> <out> | rel <xml> <out> | inspect <file> [names] | version"),
            };

            stdout.WriteLine(JsonSerializer.Serialize(result));
            stdout.Flush();
            return 0;
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine(ex is ArgumentException || ex is InvalidDataException ? ex.Message : ex.ToString());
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

    static RpfFileEntry Entry(string path)
    {
        string name = Path.GetFileName(path);
        return new RpfBinaryFileEntry { Name = name, NameLower = name.ToLowerInvariant() };
    }
}
