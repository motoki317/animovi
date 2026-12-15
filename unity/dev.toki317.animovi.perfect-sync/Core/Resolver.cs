using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace Animovi.PerfectSync
{
    public enum State { Matched, AlreadySet, NotFound, Inactive, Ambiguous }

    public sealed class Row<T> where T : class
    {
        public readonly string Channel, Shape;
        public readonly T Mesh;
        public readonly State Status;
        public readonly float Weight;
        public string WeightLabel => Weight.ToString("0%", CultureInfo.InvariantCulture);
        public bool Selected;

        internal Row(string channel, State status, string shape = null, T mesh = null, float weight = 0)
        {
            (Channel, Status, Shape, Mesh, Weight) = (channel, status, shape, mesh, weight);
            Selected = status == State.Matched;
        }
    }

    public static class Resolver
    {
        static readonly StringComparer Names = StringComparer.OrdinalIgnoreCase;
        static readonly string[] Channels = ("EyeBlinkLeft EyeBlinkRight EyeLookDownLeft EyeLookDownRight " +
            "EyeLookInLeft EyeLookInRight EyeLookOutLeft EyeLookOutRight EyeLookUpLeft EyeLookUpRight " +
            "EyeSquintLeft EyeSquintRight EyeWideLeft EyeWideRight JawForward JawLeft JawRight JawOpen " +
            "MouthClose MouthFunnel MouthPucker MouthLeft MouthRight MouthSmileLeft MouthSmileRight " +
            "MouthFrownLeft MouthFrownRight MouthDimpleLeft MouthDimpleRight MouthStretchLeft MouthStretchRight " +
            "MouthRollLower MouthRollUpper MouthShrugLower MouthShrugUpper MouthPressLeft MouthPressRight " +
            "MouthLowerDownLeft MouthLowerDownRight MouthUpperUpLeft MouthUpperUpRight BrowDownLeft BrowDownRight " +
            "BrowInnerUp BrowOuterUpLeft BrowOuterUpRight CheekPuff CheekSquintLeft CheekSquintRight " +
            "NoseSneerLeft NoseSneerRight TongueOut").Split(' ');

        static readonly Dictionary<string, string> Aliases = new Dictionary<string, string>
        {
            ["EyeBlinkLeft"] = "EyeClosedLeft", ["EyeBlinkRight"] = "EyeClosedRight", ["MouthClose"] = "MouthClosed",
            ["MouthFunnel"] = "LipFunnel", ["MouthPucker"] = "LipPucker", ["MouthRollUpper"] = "LipSuckUpper",
            ["MouthRollLower"] = "LipSuckLower", ["MouthShrugUpper"] = "MouthRaiserUpper", ["MouthShrugLower"] = "MouthRaiserLower"
        };

        public static Row<T>[] Plan<T>(IEnumerable<(T mesh, string shape, bool active)> shapes, IEnumerable<string> authored) where T : class
        {
            const string prefix = "blendShape.";
            var reserved = new HashSet<string>(authored.Where(n => !string.IsNullOrEmpty(n)).Select(n =>
                n.StartsWith(prefix, StringComparison.OrdinalIgnoreCase) ? n.Substring(prefix.Length) : n), Names);
            var targets = shapes.ToLookup(s => s.shape, Names);
            Row<T> Match(string channel, string name, float weight)
            {
                var hits = targets[name].ToArray();
                if (hits.Length == 0) return new Row<T>(channel, State.NotFound);
                // The exporter binds a Custom expression's blendshape by name only, so a name on several meshes is ambiguous.
                if (hits.Length > 1) return new Row<T>(channel, State.Ambiguous, name);
                var hit = hits[0];
                return hit.active ? new Row<T>(channel, State.Matched, hit.shape, hit.mesh, weight)
                    : new Row<T>(channel, State.Inactive, hit.shape);
            }
            var rows = Channels.ToDictionary(c => c, c =>
            {
                if (reserved.Contains(c)) return new Row<T>(c, State.AlreadySet);
                var row = Match(c, c, 1);
                if (!row.Selected && Aliases.TryGetValue(c, out var alias))
                {
                    var alternative = Match(c, alias, 1);
                    if (alternative.Status != State.NotFound) return alternative;
                }
                return row;
            });
            // VRM viewers add active expression weights, so two sides at 100% would drive a shared shape to 200%.
            foreach (var pair in new[] { "MouthPress", "NoseSneer" })
            {
                var sides = new[] { pair + "Left", pair + "Right" };
                if (sides.Any(s => rows[s].Selected || rows[s].Status == State.AlreadySet)) continue;
                foreach (var side in sides)
                {
                    var half = Match(side, pair, .5f);
                    if (half.Status != State.NotFound) rows[side] = half;
                }
            }
            return Channels.Select(c => rows[c]).ToArray();
        }
    }
}
