"""Tests for uCode+ spatial algebra and scene representation."""

import unittest
from spatial import Voxel, SpatialScene, SpatialIndex, SpatialQuery


class TestSpatial(unittest.TestCase):
    def test_voxel_creation_and_command(self):
        voxel = Voxel(x=1, y=2, z=3, block_type="minecraft:stone")
        cmd = voxel.to_command()
        self.assertEqual(cmd, "setblock ~1 ~2 ~3 minecraft:stone")

    def test_spatial_scene(self):
        scene = SpatialScene(name="test_scene")
        voxel = Voxel(x=0, y=0, z=0, block_type="minecraft:oak_planks")
        scene.add_voxel(voxel)
        self.assertEqual(scene.voxel_count, 1)
        self.assertEqual(scene.get_voxel(0, 0, 0), voxel)

    def test_spatial_index(self):
        index = SpatialIndex()
        index.add_entity("e1", (0.0, 0.0, 0.0), "cube")
        index.add_entity("e2", (5.0, 0.0, 0.0), "sphere")
        index.add_entity("e3", (20.0, 0.0, 0.0), "cube")

        nearest = index.find_nearest((1.0, 0.0, 0.0))
        self.assertIsNotNone(nearest)
        self.assertEqual(nearest.entity_id, "e1")

        results = index.query(SpatialQuery(center=(0.0, 0.0, 0.0), radius=10.0))
        self.assertEqual(len(results), 2)


if __name__ == "__main__":
    unittest.main()
