/**
 * MATCHING-03A3.1 - Multi-Product Member Architecture Test
 */

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  newMember,
  newPiece,
  memberPieces,
  addPieceToMember,
  removePieceFromMember,
  updatePieceInMember,
  extractAllProductConfigs,
  countMembers,
  countProductPieces,
  getMembersWithPieces,
  type Member,
  type Workspace,
} from "../../src/lib/matchingStudio";

describe("MATCHING-03A3.1 Multi-Product Member Architecture", () => {
  
  test("creates a new piece with unique ID", () => {
    const memberId = "member-123";
    const piece = newPiece(memberId);
    
    assert.ok(piece.id, "Piece should have an ID");
    assert.equal(piece.id.length > 0, true, "Piece ID should not be empty");
    assert.equal(piece.memberId, memberId);
    assert.equal(piece.productId, "");
    assert.equal(piece.quantity, 1);
  });

  test("adds multiple pieces to same member", () => {
    let member = newMember("father", 1, "shared", []);
    
    member = addPieceToMember(member, { productId: "tshirt-1", variantDocId: "var-1", size: "M", quantity: 1 });
    member = addPieceToMember(member, { productId: "cap-1", variantDocId: "var-2", size: "Standard", quantity: 1 });
    member = addPieceToMember(member, { productId: "phone-1", variantDocId: "var-3", size: "iPhone 16 Pro", quantity: 1 });
    
    const pieces = memberPieces(member);
    assert.equal(pieces.length, 3, "Father should have 3 pieces");
  });

  test("updates a specific piece without affecting others", () => {
    let member = newMember("father", 1, "shared", []);
    
    member = addPieceToMember(member, { productId: "tshirt-1", variantDocId: "var-1", size: "M" });
    member = addPieceToMember(member, { productId: "cap-1", variantDocId: "var-2", size: "Standard" });
    
    const pieces = memberPieces(member);
    const tshirtPiece = pieces.find(p => p.productId === "tshirt-1");
    assert.ok(tshirtPiece);
    
    member = updatePieceInMember(member, tshirtPiece!.id, { size: "L", quantity: 2 });
    
    const updatedPieces = memberPieces(member);
    const updatedTshirt = updatedPieces.find(p => p.productId === "tshirt-1");
    const updatedCap = updatedPieces.find(p => p.productId === "cap-1");
    
    assert.equal(updatedTshirt?.size, "L", "T-shirt size should be updated");
    assert.equal(updatedTshirt?.quantity, 2, "T-shirt quantity should be updated");
    assert.equal(updatedCap?.size, "Standard", "Cap should be unchanged");
  });

  test("removes one piece while preserving others", () => {
    let member = newMember("father", 1, "shared", []);
    
    member = addPieceToMember(member, { productId: "tshirt-1", variantDocId: "var-1" });
    member = addPieceToMember(member, { productId: "cap-1", variantDocId: "var-2" });
    
    const pieces = memberPieces(member);
    const pieceToRemove = pieces.find(p => p.productId === "tshirt-1");
    assert.ok(pieceToRemove);
    
    member = removePieceFromMember(member, pieceToRemove!.id);
    
    const remainingPieces = memberPieces(member);
    assert.equal(remainingPieces.length, 1, "Should have one piece remaining");
    assert.equal(remainingPieces[0].productId, "cap-1");
  });

  test("three members with seven products scenario", () => {
    // Father: 3 products
    let father = newMember("father", 1, "shared", []);
    father = addPieceToMember(father, { productId: "tshirt-1", variantDocId: "v1", size: "M" });
    father = addPieceToMember(father, { productId: "cap-1", variantDocId: "v2", size: "Standard" });
    father = addPieceToMember(father, { productId: "phone-1", variantDocId: "v3", size: "iPhone 16 Pro" });

    // Mother: 2 products
    let mother = newMember("mother", 1, "shared", []);
    mother = addPieceToMember(mother, { productId: "tshirt-1", variantDocId: "v1", size: "S" });
    mother = addPieceToMember(mother, { productId: "phone-1", variantDocId: "v4", size: "iPhone 16" });

    // Child: 2 products
    let child = newMember("son", 1, "shared", []);
    child = addPieceToMember(child, { productId: "tshirt-2", variantDocId: "v5", size: "8" });
    child = addPieceToMember(child, { productId: "cap-2", variantDocId: "v6", size: "Standard" });

    const workspace: Workspace = {
      version: 2,
      id: "workspace-1",
      templateId: null,
      slug: "",
      title: "Test",
      revision: 0,
      layers: [],
      members: [father, mother, child],
    };

    assert.equal(countMembers(workspace), 3, "Should have exactly 3 members");
    assert.equal(countProductPieces(workspace), 7, "Should have exactly 7 product pieces");
  });

  test("different sizes for same product across members", () => {
    let father = newMember("father", 1, "shared", []);
    let mother = newMember("mother", 1, "shared", []);
    
    father = addPieceToMember(father, { productId: "tshirt-1", variantDocId: "v1", size: "M" });
    mother = addPieceToMember(mother, { productId: "tshirt-1", variantDocId: "v1", size: "S" });
    
    const fatherPieces = memberPieces(father);
    const motherPieces = memberPieces(mother);
    
    assert.equal(fatherPieces[0].size, "M");
    assert.equal(motherPieces[0].size, "S");
  });

  test("converts legacy single-product member to piece", () => {
    const legacyMember: Member = {
      id: "legacy-1",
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
    
    const pieces = memberPieces(legacyMember);
    
    assert.equal(pieces.length, 1, "Legacy member should be converted to single piece");
    assert.equal(pieces[0].productId, "tshirt-1");
  });

  test("serializes and deserializes multi-piece workspace", () => {
    let father = newMember("father", 1, "shared", []);
    father = addPieceToMember(father, { productId: "tshirt-1", variantDocId: "v1", size: "M" });
    father = addPieceToMember(father, { productId: "cap-1", variantDocId: "v2", size: "Standard" });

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
    
    assert.equal(restored.members.length, 1);
    const restoredPieces = memberPieces(restored.members[0]);
    assert.equal(restoredPieces.length, 2);
  });

  test("extracts product configs for aggregate calculations", () => {
    let father = newMember("father", 1, "shared", []);
    father = addPieceToMember(father, { productId: "tshirt-1", variantDocId: "v1", size: "M", quantity: 2 });
    father = addPieceToMember(father, { productId: "cap-1", variantDocId: "v2", size: "Standard", quantity: 1 });

    let mother = newMember("mother", 1, "shared", []);
    mother = addPieceToMember(mother, { productId: "tshirt-1", variantDocId: "v1", size: "S", quantity: 1 });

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
    
    assert.equal(configs.length, 3, "Should extract 3 product configs");
  });

  test("piece IDs remain stable across operations", () => {
    let member = newMember("father", 1, "shared", []);
    member = addPieceToMember(member, { productId: "tshirt-1" });
    member = addPieceToMember(member, { productId: "cap-1" });
    
    const piecesBefore = memberPieces(member);
    const firstPieceId = piecesBefore[0].id;
    
    member = updatePieceInMember(member, piecesBefore[1].id, { quantity: 3 });
    
    const piecesAfter = memberPieces(member);
    const firstPieceAfter = piecesAfter.find(p => p.id === firstPieceId);
    
    assert.ok(firstPieceAfter, "First piece should still exist");
  });

  test("each piece has globally unique ID within workspace", () => {
    let father = newMember("father", 1, "shared", []);
    let mother = newMember("mother", 1, "shared", []);
    
    father = addPieceToMember(father, { productId: "tshirt-1" });
    mother = addPieceToMember(mother, { productId: "tshirt-1" });
    father = addPieceToMember(father, { productId: "cap-1" });
    
    const fatherPieces = memberPieces(father);
    const motherPieces = memberPieces(mother);
    
    const allIds = [...fatherPieces.map(p => p.id), ...motherPieces.map(p => p.id)];
    const uniqueIds = new Set(allIds);
    
    assert.equal(allIds.length, uniqueIds.size, "All piece IDs should be unique");
  });
});