using System;
using System.Linq;
using NUnit.Framework;
using Animovi.PerfectSync;

public class ResolverTests
{
    static (string mesh, string shape, bool active)[] Body(params string[] shapes) => shapes.Select(s => ("Body", s, true)).ToArray();
    static Row<string>[] Plan(string[] targets, params string[] authored) => Resolver.Plan(Body(targets), authored);

    [Test]
    public void ModuleWith181ShapesGenerates47Customs()
    {
        var paired = "EyeWide EyeSquint EyeLookUp EyeLookDown MouthSmile MouthDimple MouthFrown MouthStretch MouthUpperUp MouthLowerDown BrowDown BrowOuterUp CheekSquint EyeClosed".Split(' ');
        var shapes = paired.SelectMany(p => new[] { p + "Left", p + "Right" }).Concat(
            "JawOpen JawForward JawLeft JawRight MouthLeft MouthRight BrowInnerUp CheekPuff MouthClosed LipSuckUpper LipSuckLower LipFunnel LipPucker MouthRaiserUpper MouthRaiserLower MouthPress NoseSneer".Split(' ')).ToList();
        shapes.AddRange(Enumerable.Range(0, 181 - shapes.Count).Select(i => "Unmapped" + i));
        var rows = Plan(shapes.ToArray());
        Assert.That(rows.Length, Is.EqualTo(52));
        Assert.That(rows.Count(r => r.Selected), Is.EqualTo(47));
    }

    [Test]
    public void HandAuthoredAvatarGetsNoAdditionalEntries()
    {
        var authored = "EyeBlinkLeft EyeBlinkRight EyeWideLeft EyeWideRight EyeSquintLeft EyeSquintRight BrowDownLeft BrowDownRight BrowInnerUp JawOpen MouthFunnel MouthPucker MouthFrownLeft MouthFrownRight MouthSmileLeft MouthSmileRight".Split(' ');
        var rows = Plan(new[]{"mouth_a", "mouth_i"}, authored);
        Assert.That(rows.Count(r => r.Status == State.AlreadySet), Is.EqualTo(16));
        Assert.That(rows.Where(r => r.Selected), Is.Empty);
    }

    [TestCase("EyeClosedLeft", "EyeBlinkLeft")]
    [TestCase("EyeClosedRight", "EyeBlinkRight")]
    [TestCase("MouthClosed", "MouthClose")]
    [TestCase("LipSuckLower", "MouthRollLower")]
    [TestCase("LipSuckUpper", "MouthRollUpper")]
    [TestCase("LipFunnel", "MouthFunnel")]
    [TestCase("LipPucker", "MouthPucker")]
    [TestCase("MouthRaiserUpper", "MouthShrugUpper")]
    [TestCase("MouthRaiserLower", "MouthShrugLower")]
    public void UnifiedAliasDrivesOneChannel(string shape, string channel)
    {
        var rows = Plan(new[] { shape });
        Assert.That(rows.Single(r => r.Selected).Channel, Is.EqualTo(channel));
    }

    [Test]
    public void ReservedSidePreventsCombinedFallback()
    {
        var rows = Plan(new[] { "MouthPress" }, "blendShape.MOUTHPRESSLEFT");
        Assert.That(rows.Single(r => r.Channel == "MouthPressLeft").Status, Is.EqualTo(State.AlreadySet));
        Assert.That(rows.Single(r => r.Channel == "MouthPressRight").Status, Is.EqualTo(State.NotFound));
    }

    [Test]
    public void AmbiguousExactNameStillAllowsUniqueAlias()
    {
        var rows = Plan(new[] { "EyeBlinkLeft", "eyeblinkleft", "EyeClosedLeft", "jawOPEN", "JawOpen" });
        Assert.That(rows.Single(r => r.Channel == "EyeBlinkLeft").Shape, Is.EqualTo("EyeClosedLeft"));
        Assert.That(rows.Single(r => r.Channel == "JawOpen").Status, Is.EqualTo(State.Ambiguous));
    }

    [Test, SetCulture("fr-FR")]
    public void ReviewDistinguishesUnavailableTargetsAndShowsExactSpelling()
    {
        var shapes = Body("JawOpen", "EyeClosedLeft", "eyeBLINKLeft", "MouthPress", "MouthPressRight", "NoseSneer").Concat(
            new[] { ("Hidden", "jawOPEN", false), ("Hidden", "TongueOut", false) });
        var rows = Resolver.Plan(shapes, new[] { "blendShape.MOUTHLEFT" }).ToDictionary(r => r.Channel);
        Assert.That(rows["JawOpen"].Status, Is.EqualTo(State.Ambiguous));
        Assert.That(rows["TongueOut"].Status, Is.EqualTo(State.Inactive));
        Assert.That(rows["JawRight"].Status, Is.EqualTo(State.NotFound));
        Assert.That(rows["MouthLeft"].Status, Is.EqualTo(State.AlreadySet));
        Assert.That(rows["MouthPressLeft"].Selected, Is.False);
        Assert.That(rows["EyeBlinkLeft"].Shape, Is.EqualTo("eyeBLINKLeft"));
        Assert.That(rows["EyeBlinkLeft"].WeightLabel, Is.EqualTo("100%"));
        Assert.That(rows["NoseSneerLeft"].WeightLabel, Is.EqualTo("50%"));
    }
}
