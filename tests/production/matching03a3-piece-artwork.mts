/**
 * MATCHING-03A3.2 - Independent Piece Artwork Test
 */

import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  newMember,
  newPiece,
  memberPieces,
  addPieceToMember,
  removePieceFromMember,
  updatePieceInMember,
  updateMemberPieces,
  pieceArt,
  pieceTransform,
  applyPieceTransform,
  pieceHasIndependentArtwork,
  pieceHasPersonalText,
  updatePieceArtwork,
  addPiecePersonalText,
  extractAllProductConfigs,
  countMembers,
  countProductPieces,
  getMembersWithPieces,
  type Member,
  type Piece,
  type Workspace,
  type Layer,
} from "../../src/lib/matchingStudio";

// Internal function for testing - deriveLegacyPieceId is not exported
function deriveLegacyPieceId(memberId: string, productId: string, variantDocId: string): string {
  const data = `${memberId}:${productId}:${variantDocId}`;
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    const char = data.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return "legacy-" + Math.abs(hash).toString(16).padStart(8, "0") + "-" + productId.slice(0, 8);
}

describe("MATCHING-03A3.2 Independent Piece Artwork", () => {

  describe("Legacy Piece ID Stability", () => {
    
    test("legacy piece ID is stable across repeated reads", () => {
      const legacyMember: Member = {
        id: "member-123",
        roleId: "father",
        roleLabel: "Father",
        personalName: "Ahmet",
        productId: "tshirt-1",
        variantDocId: "v1",
        size: "M",
        face: "front",
        placementId: "full",
        revision: "rev-1",
        quantity: 1,
        personalization: { mode: "shared" },
      };
      
      // Call multiple times
      const pieces1 = memberPieces(legacyMember);
      const pieces2 = memberPieces(legacyMember);
      const pieces3 = memberPieces(legacyMember);
      
      assert.equal(pieces1[0].id, pieces2[0].id, "Piece ID should be stable");
      assert.equal(pieces2[0].id, pieces3[0].id, "Piece ID should be stable");
    });
    
    test("deriveLegacyPieceId produces consistent IDs", () => {
      const id1 = deriveLegacyPieceId("member-1", "product-1", "variant-1");
      const id2 = deriveLegacyPieceId("member-1", "product-1", "variant-1");
      const id3 = deriveLegacyPieceId("member-1", "product-1", "variant-1");
      
      assert.equal(id1, id2, "Same inputs should produce same ID");
      assert.equal(id2, id3, "Same inputs should produce same ID");
    });
    
    test("different inputs produce different IDs", () => {
      const id1 = deriveLegacyPieceId("member-1", "product-1", "variant-1");
      const id2 = deriveLegacyPieceId("member-1", "product-1", "variant-2");
      const id3 = deriveLegacyPieceId("member-2", "product-1", "variant-1");
      
      assert.notEqual(id1, id2, "Different variants should produce different IDs");
      assert.notEqual(id2, id3, "Different members should produce different IDs");
    });
    
    test("removing last piece does not restore legacy product", () => {
      let member = newMember("father", 1, "shared", []);
      member = { ...member, productId: "tshirt-1", variantDocId: "v1" };
      
      // Add pieces through new mechanism
      member = addPieceToMember(member, { productId: "cap-1", variantDocId: "v2" });
      
      const pieces = memberPieces(member);
      assert.ok(pieces.length >= 1);
      
      // Remove all pieces
      member = updateMemberPieces(member, []);
      
      // Verify no legacy product is resurrected
      const emptyPieces = memberPieces(member);
      assert.equal(emptyPieces.length, 0, "Should have no pieces");
      assert.equal(member.productId, "", "Legacy productId should be cleared");
    });
  });

  describe("One-to-Many-to-One Transitions", () => {
    
    test("adding multiple pieces preserves identity", () => {
      let member = newMember("father", 1, "shared", []);
      
      // Start with one product
      member = addPieceToMember(member, { productId: "tshirt-1", variantDocId: "v1", size: "M" });
      const firstPieceId = memberPieces(member)[0].id;
      
      // Add second product
      member = addPieceToMember(member, { productId: "cap-1", variantDocId: "v2", size: "Standard" });
      const piecesAfterAdd = memberPieces(member);
      
      assert.equal(piecesAfterAdd.length, 2, "Should have 2 pieces");
      assert.equal(piecesAfterAdd[0].id, firstPieceId, "First piece ID should be preserved");
      
      // Remove second product - should get back to single piece
      member = removePieceFromMember(member, piecesAfterAdd[1].id);
      const finalPieces = memberPieces(member);
      
      assert.equal(finalPieces.length, 1, "Should have 1 piece");
      assert.equal(finalPieces[0].id, firstPieceId, "Original piece ID should be preserved");
    });
  });

  describe("Independent Artwork Per Piece", () => {
    
    const sharedLayers: Layer[] = [
      { id: "shared-1", type: "rect", left: 100, top: 100, width: 100, height: 100, fill: "#ff0000" },
      { id: "shared-2", type: "textbox", left: 200, top: 200, text: "Shared Text", fontSize: 20 },
    ];
    
    test("piece with independent artwork uses its own layers", () => {
      const independentPiece: Piece = {
        id: "piece-1",
        memberId: "member-1",
        productId: "tshirt-1",
        variantDocId: "v1",
        size: "M",
        quantity: 1,
        personalization: {
          mode: "independent",
          layers: [
            { id: "my-art-1", type: "rect", left: 50, top: 50, width: 80, height: 80, fill: "#00ff00" },
          ],
        },
      };
      
      const art = pieceArt(sharedLayers, independentPiece);
      
      assert.equal(art.length, 1, "Should return piece's own layers");
      assert.equal(art[0].id, "my-art-1", "Should be independent layer");
    });
    
    test("piece with shared mode uses workspace layers", () => {
      const sharedPiece: Piece = {
        id: "piece-1",
        memberId: "member-1",
        productId: "tshirt-1",
        variantDocId: "v1",
        size: "M",
        quantity: 1,
        personalization: { mode: "shared" },
      };
      
      const art = pieceArt(sharedLayers, sharedPiece);
      
      assert.equal(art.length, 2, "Should return shared layers");
      assert.equal(art[0].id, "shared-1", "Should be shared layer");
    });
    
    test("piece with text mode applies personal text to shared layers", () => {
      const textPiece: Piece = {
        id: "piece-1",
        memberId: "member-1",
        productId: "tshirt-1",
        variantDocId: "v1",
        size: "M",
        quantity: 1,
        personalization: {
          mode: "text",
          values: { "shared-2": "My Name" },
          personalLayers: [],
        },
      };
      
      const art = pieceArt(sharedLayers, textPiece);
      
      // Should have shared layers plus personal layers
      assert.ok(art.length >= 2, "Should have layers");
      const textLayer = art.find(l => l.id === "shared-2");
      assert.equal(textLayer?.text, "My Name", "Text should be personalized");
    });
  });

  describe("Piece-specific Fitting", () => {
    
    test("each piece can have independent fitting", () => {
      let member = newMember("father", 1, "shared", []);
      
      // Add two pieces with different fit settings
      member = addPieceToMember(member, { 
        productId: "tshirt-1", 
        variantDocId: "v1",
        fitting: { scale: 1.5, x: 100, y: 200 }
      });
      member = addPieceToMember(member, { 
        productId: "cap-1", 
        variantDocId: "v2",
        fitting: { scale: 0.8, x: 50, y: 50 }
      });
      
      const pieces = memberPieces(member);
      const transform1 = pieceTransform(pieces[0]);
      const transform2 = pieceTransform(pieces[1]);
      
      assert.equal(transform1.scale, 1.5, "First piece scale");
      assert.equal(transform2.scale, 0.8, "Second piece scale");
      assert.equal(transform1.x, 100, "First piece x");
      assert.equal(transform2.x, 50, "Second piece x");
    });
    
    test("applyPieceTransform applies correct transformation", () => {
      const layers: Layer[] = [
        { id: "art-1", type: "rect", left: 100, top: 100, width: 50, height: 50 },
      ];
      
      const piece: Piece = {
        id: "piece-1",
        memberId: "member-1",
        productId: "tshirt-1",
        variantDocId: "v1",
        size: "M",
        quantity: 1,
        fitting: { scale: 2, x: 0, y: 0 },
      };
      
      const transformed = applyPieceTransform(layers, piece);
      
      assert.equal(transformed[0].left, 200, "Left should be scaled");
      assert.equal(transformed[0].top, 200, "Top should be scaled");
      assert.equal(transformed[0].scaleX, 2, "scaleX should be applied");
    });
  });

  describe("Independent Artwork Detection", () => {
    
    test("pieceHasIndependentArtwork returns correct value", () => {
      const independentPiece: Piece = {
        id: "piece-1",
        memberId: "member-1",
        productId: "tshirt-1",
        variantDocId: "v1",
        size: "M",
        quantity: 1,
        personalization: { mode: "independent", layers: [] },
      };
      
      const sharedPiece: Piece = {
        id: "piece-2",
        memberId: "member-1",
        productId: "cap-1",
        variantDocId: "v2",
        size: "Standard",
        quantity: 1,
        personalization: { mode: "shared" },
      };
      
      assert.equal(pieceHasIndependentArtwork(independentPiece), true);
      assert.equal(pieceHasIndependentArtwork(sharedPiece), false);
    });
    
    test("pieceHasPersonalText detects text personalization", () => {
      const textPiece: Piece = {
        id: "piece-1",
        memberId: "member-1",
        productId: "tshirt-1",
        variantDocId: "v1",
        size: "M",
        quantity: 1,
        personalization: { mode: "text", values: { "layer-1": "Ahmet" }, personalLayers: [] },
      };
      
      const independentWithText: Piece = {
        id: "piece-2",
        memberId: "member-1",
        productId: "cap-1",
        variantDocId: "v2",
        size: "Standard",
        quantity: 1,
        personalization: { 
          mode: "independent", 
          layers: [{ id: "text-1", type: "textbox", text: "Name" }] 
        },
      };
      
      const sharedPiece: Piece = {
        id: "piece-3",
        memberId: "member-1",
        productId: "phone-1",
        variantDocId: "v3",
        size: "iPhone",
        quantity: 1,
        personalization: { mode: "shared" },
      };
      
      assert.equal(pieceHasPersonalText(textPiece), true);
      assert.equal(pieceHasPersonalText(independentWithText), true);
      assert.equal(pieceHasPersonalText(sharedPiece), false);
    });
  });

  describe("Update Piece Artwork", () => {
    
    test("updatePieceArtwork sets independent mode with layers", () => {
      const piece: Piece = {
        id: "piece-1",
        memberId: "member-1",
        productId: "tshirt-1",
        variantDocId: "v1",
        size: "M",
        quantity: 1,
        personalization: { mode: "shared" },
      };
      
      const newLayers: Layer[] = [
        { id: "new-1", type: "rect", left: 100, top: 100 },
      ];
      
      const updated = updatePieceArtwork(piece, newLayers);
      
      assert.equal(updated.personalization.mode, "independent");
      assert.equal(updated.personalization.layers?.length, 1);
      assert.equal(updated.personalization.layers?.[0].id, "new-1");
    });
    
    test("addPiecePersonalText adds text to piece", () => {
      const piece: Piece = {
        id: "piece-1",
        memberId: "member-1",
        productId: "tshirt-1",
        variantDocId: "v1",
        size: "M",
        quantity: 1,
        personalization: { mode: "shared" },
      };
      
      const updated = addPiecePersonalText(piece, "layer-1", "Ahmet", { 
        color: "#ff0000", 
        fontWeight: "bold" 
      });
      
      assert.equal(updated.personalization.mode, "text");
      assert.equal(updated.personalization.values?.["layer-1"], "Ahmet");
      assert.equal(updated.personalization.colors?.["layer-1"], "#ff0000");
      assert.equal(updated.personalization.weights?.["layer-1"], "bold");
    });
  });

  describe("Two Products with Independent Artwork", () => {
    
    test("sibling pieces retain independent artwork", () => {
      let member = newMember("father", 1, "shared", []);
      
      // Add T-shirt with independent artwork
      member = addPieceToMember(member, { 
        productId: "tshirt-1", 
        variantDocId: "v1",
        personalization: {
          mode: "independent",
          layers: [{ id: "tshirt-art", type: "rect", left: 100, top: 100 }],
        }
      });
      
      // Add Cap with different independent artwork
      member = addPieceToMember(member, { 
        productId: "cap-1", 
        variantDocId: "v2",
        personalization: {
          mode: "independent",
          layers: [{ id: "cap-art", type: "circle", left: 50, top: 50 }],
        }
      });
      
      const pieces = memberPieces(member);
      const tshirt = pieces.find(p => p.productId === "tshirt-1");
      const cap = pieces.find(p => p.productId === "cap-1");
      
      assert.ok(tshirt);
      assert.ok(cap);
      assert.equal(tshirt?.personalization.mode, "independent");
      assert.equal(cap?.personalization.mode, "independent");
      assert.equal(tshirt?.personalization.layers?.[0].id, "tshirt-art");
      assert.equal(cap?.personalization.layers?.[0].id, "cap-art");
    });
    
    test("editing text on one product does not change sibling", () => {
      let member = newMember("father", 1, "shared", []);
      
      // Add T-shirt
      member = addPieceToMember(member, { 
        productId: "tshirt-1", 
        variantDocId: "v1",
        personalization: { mode: "text", values: {}, personalLayers: [] },
      });
      
      // Add Cap
      member = addPieceToMember(member, { 
        productId: "cap-1", 
        variantDocId: "v2",
        personalization: { mode: "text", values: {}, personalLayers: [] },
      });
      
      // Update T-shirt with personal text
      const pieces = memberPieces(member);
      const tshirtId = pieces.find(p => p.productId === "tshirt-1")?.id;
      assert.ok(tshirtId);
      
      member = updatePieceInMember(member, tshirtId!, {
        personalization: { mode: "text", values: { "layer-1": "Father Name" }, personalLayers: [] },
      });
      
      const updatedPieces = memberPieces(member);
      const updatedTshirt = updatedPieces.find(p => p.productId === "tshirt-1");
      const updatedCap = updatedPieces.find(p => p.productId === "cap-1");
      
      assert.equal(updatedTshirt?.personalization.values?.["layer-1"], "Father Name");
      assert.equal(updatedCap?.personalization.values?.["layer-1"], undefined, "Cap should be unchanged");
    });
  });

  describe("Shared Artwork Propagation", () => {
    
    test("shared artwork updates propagate to inheriting pieces", () => {
      const workspaceLayers: Layer[] = [
        { id: "design-1", type: "rect", left: 100, top: 100, width: 200, height: 200 },
      ];
      
      const sharedPiece: Piece = {
        id: "piece-1",
        memberId: "member-1",
        productId: "tshirt-1",
        variantDocId: "v1",
        size: "M",
        quantity: 1,
        personalization: { mode: "shared" },
      };
      
      // Get artwork using workspace shared layers
      const art = pieceArt(workspaceLayers, sharedPiece);
      
      assert.equal(art.length, 1);
      assert.equal(art[0].id, "design-1");
    });
    
    test("independent artwork remains unchanged", () => {
      const workspaceLayers: Layer[] = [
        { id: "shared-design", type: "rect" },
      ];
      
      const independentPiece: Piece = {
        id: "piece-1",
        memberId: "member-1",
        productId: "tshirt-1",
        variantDocId: "v1",
        size: "M",
        quantity: 1,
        personalization: { 
          mode: "independent", 
          layers: [{ id: "my-own", type: "circle" }] 
        },
      };
      
      const art = pieceArt(workspaceLayers, independentPiece);
      
      // Should use independent layers, not shared
      assert.equal(art.length, 1);
      assert.equal(art[0].id, "my-own");
    });
  });

  describe("Serialization and Restoration", () => {
    
    test("multi-piece workspace serializes correctly", () => {
      let father = newMember("father", 1, "shared", []);
      father = addPieceToMember(father, { 
        productId: "tshirt-1", 
        variantDocId: "v1",
        personalization: { mode: "independent", layers: [{ id: "art-1" }] },
      });
      
      const workspace: Workspace = {
        version: 2,
        id: "ws-1",
        templateId: null,
        slug: "",
        title: "Test",
        revision: 0,
        layers: [],
        members: [father],
      };
      
      const serialized = JSON.stringify(workspace);
      const restored = JSON.parse(serialized) as Workspace;
      
      assert.equal(restored.members[0].pieces?.length, 1);
      assert.equal(restored.members[0].pieces?.[0].personalization.mode, "independent");
    });
    
    test("piece IDs are preserved after serialization", () => {
      let member = newMember("father", 1, "shared", []);
      member = addPieceToMember(member, { productId: "tshirt-1", variantDocId: "v1" });
      member = addPieceToMember(member, { productId: "cap-1", variantDocId: "v2" });
      
      const piecesBefore = memberPieces(member);
      const id1 = piecesBefore[0].id;
      const id2 = piecesBefore[1].id;
      
      const serialized = JSON.stringify(member);
      const restored = JSON.parse(serialized) as Member;
      const piecesAfter = memberPieces(restored);
      
      assert.equal(piecesAfter[0].id, id1, "First piece ID should be preserved");
      assert.equal(piecesAfter[1].id, id2, "Second piece ID should be preserved");
    });
  });

  describe("Aggregate Compatibility", () => {
    
    test("extractAllProductConfigs works with multi-piece members", () => {
      let father = newMember("father", 1, "shared", []);
      father = addPieceToMember(father, { productId: "tshirt-1", variantDocId: "v1", size: "M", quantity: 2 });
      father = addPieceToMember(father, { productId: "cap-1", variantDocId: "v2", size: "Standard", quantity: 1 });

      let mother = newMember("mother", 1, "shared", []);
      mother = addPieceToMember(mother, { productId: "tshirt-1", variantDocId: "v3", size: "S", quantity: 1 });

      const workspace: Workspace = {
        version: 2,
        id: "ws-1",
        templateId: null,
        slug: "",
        title: "Test",
        revision: 0,
        layers: [],
        members: [father, mother],
      };

      const configs = extractAllProductConfigs(workspace);
      
      // Should have 3 configs: tshirt M, cap, tshirt S
      assert.equal(configs.length, 3);
      
      const tshirtM = configs.find(c => c.productId === "tshirt-1" && c.size === "M");
      const cap = configs.find(c => c.productId === "cap-1");
      const tshirtS = configs.find(c => c.productId === "tshirt-1" && c.size === "S");
      
      assert.equal(tshirtM?.quantity, 2);
      assert.equal(cap?.quantity, 1);
      assert.equal(tshirtS?.quantity, 1);
    });
  });
});