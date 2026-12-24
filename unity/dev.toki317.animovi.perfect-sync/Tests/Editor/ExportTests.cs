using System;
using System.Linq;
using com.github.hkrn;
using NUnit.Framework;
using UnityEditor;
using UnityEngine;
using Object = UnityEngine.Object;

namespace Animovi.PerfectSync.Tests
{
    public class ExportTests
    {
        [Test]
        public void ApplyAppendsEditableEntriesWithoutChangingPresetsAndSupportsUndo()
        {
            var avatar = new GameObject("Avatar");
            var mesh = new Mesh { vertices = new[] { Vector3.zero } };
            var inherited = new AnimationClip { name = "blendShape.JawOpen" };
            var folder = "Assets/PerfectSyncTest-" + Guid.NewGuid().ToString("N");
            try
            {
                var component = avatar.AddComponent<NdmfVrmExporterComponent>();
                var body = new GameObject("Face");
                body.transform.SetParent(avatar.transform);
                var renderer = body.AddComponent<SkinnedMeshRenderer>();
                renderer.sharedMesh = mesh;
                foreach (var shape in new[] { "JawOpen", "EyeClosedLeft", "TongueOut", "NoseSneer" })
                    mesh.AddBlendShapeFrame(shape, 100, new[] { Vector3.up }, null, null);
                using var so = new SerializedObject(component);
                var list = so.FindProperty("expressionCustomBlendShapes");
                list.arraySize = 1;
                var first = list.GetArrayElementAtIndex(0);
                first.FindPropertyRelative("baseType").intValue = 1;
                first.FindPropertyRelative("blendShapeAnimationClip").objectReferenceValue = inherited;
                first.FindPropertyRelative("isBinary").boolValue = true;
                so.ApplyModifiedPropertiesWithoutUndo();
                var original = EditorJsonUtility.ToJson(component);
                var rows = CustomExpressions.Plan(component);
                Assert.That(rows.Single(r => r.Channel == "JawOpen").Status, Is.EqualTo(State.AlreadySet));
                rows.Single(r => r.Channel == "TongueOut").Selected = false;
                CustomExpressions.Apply(component, rows, folder);
                so.Update();
                Assert.That(list.arraySize, Is.EqualTo(4));
                var eye = list.GetArrayElementAtIndex(1);
                Assert.That(eye.FindPropertyRelative("skinnedMeshRenderer").objectReferenceValue, Is.EqualTo(renderer));
                Assert.That(eye.FindPropertyRelative("blendShapeName").stringValue, Is.EqualTo("EyeClosedLeft"));
                Assert.That(eye.FindPropertyRelative("isBinary").boolValue, Is.False);
                Assert.That(so.FindProperty("expressionPresetBlinkLeftBlendShape.blendShapeName").stringValue, Is.Empty);
                AnimationClip Clip(int i) => (AnimationClip)list.GetArrayElementAtIndex(i).FindPropertyRelative("blendShapeAnimationClip").objectReferenceValue;
                var clip = Clip(2);
                Assert.That(Clip(3), Is.EqualTo(clip));
                Assert.That(AssetDatabase.GetAssetPath(clip), Is.EqualTo(folder + "/NoseSneer 50%.anim"));
                var binding = AnimationUtility.GetCurveBindings(clip).Single();
                Assert.That(binding.path, Is.EqualTo("Face"));
                Assert.That(binding.propertyName, Is.EqualTo("blendShape.NoseSneer"));
                Assert.That(AnimationUtility.GetEditorCurve(clip, binding).Evaluate(0), Is.EqualTo(50));
                Assert.That(CustomExpressions.Plan(component).Single(r => r.Selected).Channel, Is.EqualTo("TongueOut"));
                Undo.FlushUndoRecordObjects();
                Undo.PerformUndo();
                Assert.That(EditorJsonUtility.ToJson(component), Is.EqualTo(original));
            }
            finally
            {
                Object.DestroyImmediate(avatar);
                Object.DestroyImmediate(mesh);
                Object.DestroyImmediate(inherited);
                AssetDatabase.DeleteAsset(folder);
            }
        }

        [Test]
        public void OnlyInactiveMeshesInsideTheAvatarAreSkipped()
        {
            var avatar = new GameObject("Avatar");
            var mesh = new Mesh { vertices = new[] { Vector3.zero } };
            var hat = new Mesh { vertices = new[] { Vector3.zero } };
            try
            {
                mesh.AddBlendShapeFrame("JawOpen", 100, new[] { Vector3.up }, null, null);
                hat.AddBlendShapeFrame("CheekPuff", 100, new[] { Vector3.up }, null, null);
                var face = new GameObject("Face", typeof(SkinnedMeshRenderer));
                face.transform.SetParent(avatar.transform);
                face.GetComponent<SkinnedMeshRenderer>().sharedMesh = mesh;
                var hidden = new GameObject("Hidden");
                hidden.transform.SetParent(avatar.transform);
                var child = new GameObject("Hat", typeof(SkinnedMeshRenderer));
                child.transform.SetParent(hidden.transform);
                child.GetComponent<SkinnedMeshRenderer>().sharedMesh = hat;
                hidden.SetActive(false);
                avatar.SetActive(false);

                var rows = CustomExpressions.Plan(avatar.AddComponent<NdmfVrmExporterComponent>());

                Assert.That(rows.Single(r => r.Channel == "JawOpen").Status, Is.EqualTo(State.Matched));
                Assert.That(rows.Single(r => r.Channel == "CheekPuff").Status, Is.EqualTo(State.Inactive));
            }
            finally
            {
                Object.DestroyImmediate(avatar);
                Object.DestroyImmediate(mesh);
                Object.DestroyImmediate(hat);
            }
        }

        [Test]
        public void AddingAgainAfterUndoReusesOnlyAnUneditedClip()
        {
            var avatar = new GameObject("Avatar");
            var mesh = new Mesh { vertices = new[] { Vector3.zero } };
            var folder = "Assets/PerfectSyncTest-" + Guid.NewGuid().ToString("N");
            int Clips() => AssetDatabase.FindAssets("t:AnimationClip", new[] { folder }).Length;
            try
            {
                mesh.AddBlendShapeFrame("NoseSneer", 100, new[] { Vector3.up }, null, null);
                var face = new GameObject("Face", typeof(SkinnedMeshRenderer));
                face.transform.SetParent(avatar.transform);
                face.GetComponent<SkinnedMeshRenderer>().sharedMesh = mesh;
                var component = avatar.AddComponent<NdmfVrmExporterComponent>();
                void AddThenUndo()
                {
                    Undo.IncrementCurrentGroup();
                    CustomExpressions.Apply(component, CustomExpressions.Plan(component), folder);
                    Undo.FlushUndoRecordObjects();
                    Undo.PerformUndo();
                }

                AddThenUndo();
                AddThenUndo();
                Assert.That(Clips(), Is.EqualTo(1));

                var clip = AssetDatabase.LoadAssetAtPath<AnimationClip>(folder + "/NoseSneer 50%.anim");
                AnimationUtility.SetEditorCurve(clip, AnimationUtility.GetCurveBindings(clip).Single(), AnimationCurve.Constant(0, 0, 80));
                AddThenUndo();
                Assert.That(Clips(), Is.EqualTo(2));
            }
            finally
            {
                Object.DestroyImmediate(avatar);
                Object.DestroyImmediate(mesh);
                AssetDatabase.DeleteAsset(folder);
            }
        }
    }
}
